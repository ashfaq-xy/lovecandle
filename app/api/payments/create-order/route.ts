import { bad, json, clientIp, rateLimited, recordHit } from "@/lib/loyalty/http";
import { priceOrder, PricingError } from "@/lib/payments/pricing";
import { createRazorpayOrder, razorpayConfigured, razorpayKeyId } from "@/lib/payments/razorpay";

export const dynamic = "force-dynamic";

const NOT_CONFIGURED = "Online payment is not available yet. Please order on WhatsApp and we will confirm everything with you there.";

// POST { items: [{id, q}], coupon? } → Razorpay order for Checkout.
// The amount is computed on the server from product data.
export async function POST(req: Request) {
  if (!razorpayConfigured()) return json({ ok: false, code: "not_configured", message: NOT_CONFIGURED }, 503);
  const ip = clientIp(req);
  if (rateLimited(`pay-order:${ip}`, 30, 30)) return bad("Too many attempts. Please wait a little and try again.", 429);
  recordHit(`pay-order:${ip}`);
  let body: { items?: unknown; coupon?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    const p = await priceOrder(body.items, body.coupon);
    const receipt = `lc-${Date.now().toString(36)}`;
    const order = await createRazorpayOrder(p.amountPaise, receipt, {
      items: p.lines.map((l) => `${l.id}x${l.qty}`).join(",").slice(0, 250),
      ...(p.coupon ? { coupon: p.coupon } : {}),
    });
    return json({
      ok: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: razorpayKeyId(),
      subtotal: p.subtotal,
      discount: p.discount,
      paymentFee: p.paymentFee,
      total: p.total,
      coupon: p.coupon,
    });
  } catch (e) {
    if (e instanceof PricingError) return bad(e.message, e.status);
    console.error("[payments] create-order failed", e);
    return json({ ok: false, message: "Online payment could not be started. Please try again, or order on WhatsApp.", detail: e instanceof Error ? e.message : "unknown" }, 502);
  }
}
