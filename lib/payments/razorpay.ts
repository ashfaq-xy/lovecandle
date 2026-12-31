import "server-only";
import crypto from "crypto";
import { logError } from "@/lib/log";

// Razorpay integration (test mode until the account is approved for live).
// Keys come only from environment variables — never hardcode them here.
//   RAZORPAY_KEY_ID           server-side key id
//   RAZORPAY_KEY_SECRET       server-side secret (never sent to the browser)
//   NEXT_PUBLIC_RAZORPAY_KEY_ID  same key id, exposed to the browser for Checkout
const API = "https://api.razorpay.com/v1";

export const razorpayConfigured = () =>
  Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export const razorpayKeyId = () =>
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || "";

const authHeader = () =>
  "Basic " + Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");

export interface RazorpayOrder { id: string; amount: number; currency: string; status: string; notes?: Record<string, string>; }

/** Payment window for a Razorpay order, matching the 30-minute coupon
 *  reservation in lib/orders.ts. Without expire_by, old order ids could
 *  be collected and paid much later at a stale price/discount. */
export const RAZORPAY_ORDER_TTL_SECONDS = 30 * 60;

export async function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<RazorpayOrder> {
  const expireBy = Math.floor(Date.now() / 1000) + RAZORPAY_ORDER_TTL_SECONDS;
  const r = await fetch(`${API}/orders`, {
    method: "POST",
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes, expire_by: expireBy }),
    signal: AbortSignal.timeout(10_000),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.id) {
    logError("[payments] Razorpay order creation failed", j?.error?.description || "", { status: r.status });
    throw new Error(`order_failed:${r.status}`); // internal detail stays in server logs only
  }
  return j as RazorpayOrder;
}

export async function fetchRazorpayOrder(orderId: string): Promise<RazorpayOrder | null> {
  const r = await fetch(`${API}/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: authHeader() },
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) return null;
  return (await r.json().catch(() => null)) as RazorpayOrder | null;
}

/** Verify the Checkout signature: HMAC-SHA256(order_id + "|" + payment_id, secret). */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Verify a Razorpay webhook signature over the RAW request body using
 *  RAZORPAY_WEBHOOK_SECRET (set in the Razorpay dashboard + Vercel env). */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const webhookConfigured = () => Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
