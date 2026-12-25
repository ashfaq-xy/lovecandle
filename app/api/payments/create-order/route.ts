import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { priceOrder, PricingError } from "@/lib/payments/pricing";
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId } from "@/lib/payments/razorpay";
import { attachRazorpayOrder, createOrderRecord, failOrderRecord, OrderError, validateCustomer } from "@/lib/orders";
import { lookupPinCode } from "@/lib/pincode";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

const NOT_CONFIGURED = "Online payment is not available yet. Please order on WhatsApp and we will confirm everything with you there.";

// POST { items, coupon?, customer: {name, phone, address, pincode} }
// Prices on the server, saves the order snapshot + customer details,
// reserves the coupon atomically, then creates the Razorpay order.
export async function POST(req: Request) {
  if (!razorpayConfigured()) return json({ ok: false, code: "not_configured", message: NOT_CONFIGURED }, 503);
  if (await dbRateLimited(`pay-order:${clientIp(req)}`, 30)) return bad("Too many attempts. Please wait a little and try again.", 429);
  let body: { items?: unknown; coupon?: unknown; customer?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  let recordId: string | null = null;
  try {
    const customer = validateCustomer(body.customer);
    // A PIN code that does not exist stops the payment here too, so the
    // check cannot be bypassed from the browser. A lookup outage does not.
    if ((await lookupPinCode(customer.pincode)).status === "invalid") {
      throw new OrderError("Please enter a valid PIN code.");
    }
    const p = await priceOrder(body.items, body.coupon, { enforceMinimum: true, forOnlinePayment: true, giftWrap: customer.giftWrap });
    const record = await createOrderRecord(p, customer);
    recordId = record.id;
    // Notes carry no customer PII — name/phone/address stay in our own
    // order record, not in the payment gateway's dashboard.
    const order = await createRazorpayOrder(p.amountPaise, `lc-${record.id.slice(0, 24)}`, {
      order_ref: record.id,
      items: p.lines.map((l) => `${l.id}x${l.qty}`).join(",").slice(0, 250),
      ...(p.coupon ? { coupon: p.coupon } : {}),
    });
    await attachRazorpayOrder(record.id, order.id);
    return json({
      ok: true, orderId: order.id, amount: order.amount, currency: order.currency,
      keyId: razorpayKeyId(), subtotal: p.subtotal, discount: p.discount,
      delivery: p.delivery, deliveryConfigured: p.deliveryConfigured,
      total: p.total, coupon: p.coupon, giftWrapFee: p.giftWrapFee,
    });
  } catch (e) {
    if (recordId) await failOrderRecord(recordId);
    if (e instanceof PricingError || e instanceof OrderError) return bad(e.message, e.status);
    logError("[payments] create-order failed", e);
    return json({ ok: false, message: "Online payment could not be started. Please try again, or order on WhatsApp." }, 502);
  }
}
