import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { fetchRazorpayOrder, razorpayConfigured, verifyPaymentSignature } from "@/lib/payments/razorpay";
import { claimOrderNotification, getOrderByRazorpayId, markOrderPaid, orderNumberOf, releaseOrderNotification } from "@/lib/orders";
import { notifyOwnerOfPaidOrder } from "@/lib/order-notify";
import { createShipmentForOrder } from "@/lib/shiprocket";
import { CATALOGUE_CACHE_TAG } from "@/lib/products-server";
import { revalidateTag } from "next/cache";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Binds to the server-side order record saved at create-order time —
// items/coupon from the browser are never trusted here.
export async function POST(req: Request) {
  if (!razorpayConfigured()) return bad("Online payment is not available yet. Please order on WhatsApp.", 503);
  if (await dbRateLimited(`pay-verify:${clientIp(req)}`, 30)) return bad("Too many attempts. Please wait a little and try again.", 429);
  let body: { razorpay_order_id?: unknown; razorpay_payment_id?: unknown; razorpay_signature?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const orderId = typeof body.razorpay_order_id === "string" ? body.razorpay_order_id : "";
  const paymentId = typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const signature = typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";
  if (!verifyPaymentSignature(orderId, paymentId, signature)) {
    return bad("We could not verify this payment. If money was deducted, please message us on WhatsApp with your payment ID and we will sort it out.", 400);
  }
  try {
    const record = await getOrderByRazorpayId(orderId);
    if (!record) {
      logError("[payments] verify for unknown order");
      return bad("We could not find this order. If money was deducted, please message us on WhatsApp with your payment ID and we will sort it out.", 400);
    }
    const order = await fetchRazorpayOrder(orderId);
    if (!order || order.amount !== record.amountPaise || order.currency !== "INR") {
      logError("[payments] amount mismatch", undefined, { expectedPaise: record.amountPaise, gotPaise: order?.amount ?? null });
      return bad("The paid amount does not match this order. Please message us on WhatsApp with your payment ID and we will sort it out.", 400);
    }
    const marked = await markOrderPaid(orderId, paymentId, record.amountPaise);
    if (!marked) return bad("We could not verify this payment. Please message us on WhatsApp with your payment ID.", 400);
    // Notify the owner once (claimed atomically; the webhook path does
    // the same, so whichever lands first sends it). Never blocks verify.
    if (!marked.alreadyPaid && !marked.couponHold) {
      revalidateTag(CATALOGUE_CACHE_TAG); // stock counts may have moved
      void createShipmentForOrder(marked.order); // no-op until configured
    }
    if (await claimOrderNotification(marked.order.id)) {
      if (!(await notifyOwnerOfPaidOrder(marked.order))) {
        await releaseOrderNotification(marked.order.id);
      }
    }
    const o = marked.order;
    return json({
      ok: true, alreadyVerified: marked.alreadyPaid, paymentId, orderId,
      orderNumber: orderNumberOf(o.id),
      subtotal: o.subtotal, discount: o.discount, delivery: o.delivery,
      deliveryConfigured: o.deliveryConfigured, total: o.total,
      coupon: o.coupon, couponRedeemed: marked.couponRedeemed, couponHold: marked.couponHold, lines: o.lines,
      giftWrapFee: o.giftWrapFee, invoiceNo: o.invoiceNo,
      customer: o.customer,
    });
  } catch (e) {
    logError("[payments] verify failed", e);
    return bad("Payment verification hit a problem. If money was deducted, please message us on WhatsApp with your payment ID.", 500);
  }
}
