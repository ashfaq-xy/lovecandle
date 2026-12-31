import { json } from "@/lib/loyalty/http";
import { verifyWebhookSignature, webhookConfigured } from "@/lib/payments/razorpay";
import { claimOrderNotification, markOrderPaid, releaseOrderNotification } from "@/lib/orders";
import { notifyOwnerOfPaidOrder } from "@/lib/order-notify";
import { createShipmentForOrder } from "@/lib/shiprocket";
import { CATALOGUE_CACHE_TAG } from "@/lib/products-server";
import { revalidateTag } from "next/cache";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// Razorpay webhook (payment.captured / order.paid). Records the payment
// and redeems the coupon even if the customer closes the browser after
// paying. Idempotent with the browser verify path.
export async function POST(req: Request) {
  if (!webhookConfigured()) return json({ ok: false, message: "Webhook not configured." }, 503);
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return json({ ok: false, message: "Invalid signature." }, 400);
  }
  let event: { event?: string; payload?: Record<string, { entity?: Record<string, unknown> }> };
  try { event = JSON.parse(raw); } catch { return json({ ok: false, message: "Invalid payload." }, 400); }
  const payment = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const orderId = String(payment?.order_id ?? orderEntity?.id ?? "");
  const paymentId = String(payment?.id ?? "");
  const amount = Number(payment?.amount ?? orderEntity?.amount ?? 0);
  if ((event.event === "payment.captured" || event.event === "order.paid") && orderId && paymentId && amount > 0) {
    try {
      const marked = await markOrderPaid(orderId, paymentId, amount);
      if (!marked) logError("[payments] webhook for unknown/mismatched order");
      else {
        if (!marked.alreadyPaid && !marked.couponHold) {
          revalidateTag(CATALOGUE_CACHE_TAG);
          void createShipmentForOrder(marked.order);
        }
        if (await claimOrderNotification(marked.order.id)) {
          if (!(await notifyOwnerOfPaidOrder(marked.order))) {
            await releaseOrderNotification(marked.order.id);
          }
        }
      }
    } catch (e) {
      logError("[payments] webhook handling failed", e);
      return json({ ok: false, message: "Handling failed." }, 500);
    }
  }
  return json({ ok: true });
}
