import "server-only";
import { orderNumberOf, type OrderRecord } from "./orders";
import { emailTemplate, type EmailKind } from "./round4-core";
import { logError } from "@/lib/log";

// Owner notification for paid orders, so fulfilment never depends on the
// customer tapping the WhatsApp confirmation link. Env-configured and
// off until Ashfaq sets it up in Vercel (no paid service required):
//   ORDER_NOTIFY_WEBHOOK_URL  POSTed a JSON summary (works with free
//                             webhook receivers / automation tools)
//   ORDER_NOTIFY_EMAIL + RESEND_API_KEY (+ optional ORDER_NOTIFY_FROM)
//                             sends a plain email via Resend's HTTP API;
//                             ORDER_NOTIFY_EMAIL may list several
//                             addresses separated by commas (owner
//                             decision: notify both Ashfaq and Isha)
// Callers claim the notification atomically on the order record first
// (claimOrderNotification), so browser verify + Razorpay webhook racing
// each other can never notify twice. Never throws: a notification
// failure must not fail a payment that already succeeded.

export function orderNotifyConfigured(): { webhook: boolean; email: boolean } {
  return {
    webhook: Boolean(process.env.ORDER_NOTIFY_WEBHOOK_URL),
    email: Boolean(process.env.ORDER_NOTIFY_EMAIL && process.env.RESEND_API_KEY),
  };
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function orderSummaryText(o: OrderRecord): string {
  const lines = o.lines.map((l) => `• ${l.name} × ${l.qty} – ${inr(l.lineTotal)}`);
  return [
    `New paid order — LOVE CANDLE`,
    ...lines,
    `Subtotal: ${inr(o.subtotal)}`,
    ...(o.coupon ? [`Coupon ${o.coupon}: −${inr(o.discount)}`] : []),
    ...(o.giftWrapFee > 0 ? [`Gift wrap: ${inr(o.giftWrapFee)}`] : []),
    `Delivery: ${o.deliveryConfigured ? (o.delivery > 0 ? inr(o.delivery) : "Free") : "To be confirmed on WhatsApp"}`,
    `Paid: ${inr(o.total)}`,
    `Payment ID: ${o.paymentId ?? ""}`,
    ...(o.invoiceNo ? [`Invoice: ${o.invoiceNo}`] : []),
    ``,
    `Buyer: ${o.customer.buyerName ?? o.customer.name} (${o.customer.buyerPhone ?? o.customer.phone})`,
    ...(o.customer.email ? [`Email: ${o.customer.email}`] : []),
    ...(o.customer.isGift ? [`Recipient: ${o.customer.name} (${o.customer.phone})`] : []),
    `Delivery address: ${o.customer.address} – ${o.customer.pincode}`,
    ...(o.giftNote ? [`Gift note: ${o.giftNote}`] : []),
  ].join("\n");
}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<boolean> {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch (e) {
    logError("[orders] owner notification request failed", e);
    return false;
  }
}

/** Send the notification. Returns true when at least one configured
 *  channel accepted it; false when nothing is configured or all failed. */
export async function notifyOwnerOfPaidOrder(o: OrderRecord): Promise<boolean> {
  const cfg = orderNotifyConfigured();
  if (!cfg.webhook && !cfg.email) return false;
  const text = orderSummaryText(o);
  let sent = false;
  if (cfg.webhook) {
    sent =
      (await postJson(process.env.ORDER_NOTIFY_WEBHOOK_URL as string, {}, {
        event: "order.paid",
        orderId: o.id,
        paymentId: o.paymentId,
        total: o.total,
        lines: o.lines,
        customer: o.customer,
        giftNote: o.giftNote,
        text,
      })) || sent;
  }
  if (cfg.email) {
    sent =
      (await postJson(
        "https://api.resend.com/emails",
        { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
        {
          from: process.env.ORDER_NOTIFY_FROM || "LOVE CANDLE <onboarding@resend.dev>",
          to: (process.env.ORDER_NOTIFY_EMAIL as string).split(",").map((e) => e.trim()).filter(Boolean),
          subject: `New paid order ${inr(o.total)} — LOVE CANDLE`,
          text,
        }
      )) || sent;
  }
  if (!sent) logError("[orders] owner notification failed for order");
  return sent;
}

/* ---------- Customer email templates (round 4) ----------
 * Confirmation / shipped / delivered emails, sent only when email is
 * configured (RESEND_API_KEY + ORDER_NOTIFY_FROM) AND the order carries
 * a customer email. Until then the templates are preview-only in admin
 * and WhatsApp remains the customer update channel. Never throws. */

export function customerEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendCustomerEmail(
  kind: EmailKind, o: OrderRecord, email: string | null | undefined
): Promise<boolean> {
  if (!customerEmailConfigured() || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return false;
  const t = emailTemplate(kind, {
    orderNumber: orderNumberOf(o.id), customerName: o.customer.name,
    total: o.total, trackingUrl: o.trackingUrl, awbCode: o.awbCode, lines: o.lines,
  });
  return postJson(
    "https://api.resend.com/emails",
    { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    {
      from: process.env.ORDER_NOTIFY_FROM || "LOVE CANDLE <onboarding@resend.dev>",
      to: [email], subject: t.subject, html: t.html, text: t.text,
    }
  );
}
