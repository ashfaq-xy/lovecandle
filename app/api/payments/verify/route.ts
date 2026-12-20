import { bad, json, clientIp, rateLimited, recordHit } from "@/lib/loyalty/http";
import { priceOrder, PricingError } from "@/lib/payments/pricing";
import { fetchRazorpayOrder, razorpayConfigured, verifyPaymentSignature } from "@/lib/payments/razorpay";
import { recordVerifiedPayment } from "@/lib/payments/payment-record";
import { redeemCoupon } from "@/lib/loyalty/service";

export const dynamic = "force-dynamic";

// POST { razorpay_order_id, razorpay_payment_id, razorpay_signature, items, coupon? }
// Verifies the payment signature, cross-checks the paid amount against a
// fresh server-side pricing, then redeems the coupon (if one was applied).
export async function POST(req: Request) {
  if (!razorpayConfigured()) return bad("Online payment is not available yet. Please order on WhatsApp.", 503);
  const ip = clientIp(req);
  if (rateLimited(`pay-verify:${ip}`, 30, 30)) return bad("Too many attempts. Please wait a little and try again.", 429);
  recordHit(`pay-verify:${ip}`);
  let body: { razorpay_order_id?: unknown; razorpay_payment_id?: unknown; razorpay_signature?: unknown; items?: unknown; coupon?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const orderId = typeof body.razorpay_order_id === "string" ? body.razorpay_order_id : "";
  const paymentId = typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const signature = typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";
  if (!verifyPaymentSignature(orderId, paymentId, signature)) {
    return bad("We could not verify this payment. If money was deducted, please message us on WhatsApp with your payment ID and we will sort it out.", 400);
  }
  try {
    const p = await priceOrder(body.items, body.coupon);
    const order = await fetchRazorpayOrder(orderId);
    if (!order || order.amount !== p.amountPaise || order.currency !== "INR") {
      console.error("[payments] amount mismatch", { orderId, expected: p.amountPaise, got: order?.amount });
      return bad("The paid amount does not match this order. Please message us on WhatsApp with your payment ID and we will sort it out.", 400);
    }
    // Record the payment once: a replayed verify returns the same success
    // without redeeming the coupon a second time.
    const recorded = await recordVerifiedPayment(paymentId, orderId, p.amountPaise);
    if (recorded === "duplicate") {
      return json({
        ok: true,
        alreadyVerified: true,
        paymentId,
        orderId,
        subtotal: p.subtotal,
        discount: p.discount,
        paymentFee: p.paymentFee,
        total: p.total,
        coupon: p.coupon,
        couponRedeemed: false,
        lines: p.lines,
      });
    }
    let couponRedeemed = false;
    if (p.coupon) {
      const r = await redeemCoupon(p.coupon);
      couponRedeemed = r === "redeemed";
      if (!couponRedeemed) console.error("[payments] coupon redeem after payment returned", r, p.coupon);
    }
    return json({
      ok: true,
      paymentId,
      orderId,
      subtotal: p.subtotal,
      discount: p.discount,
      paymentFee: p.paymentFee,
      total: p.total,
      coupon: p.coupon,
      couponRedeemed,
      lines: p.lines,
    });
  } catch (e) {
    if (e instanceof PricingError) return bad(e.message, e.status);
    console.error("[payments] verify failed", e);
    return bad("Payment verification hit a problem. If money was deducted, please message us on WhatsApp with your payment ID.", 500);
  }
}
