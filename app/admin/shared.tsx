"use client";

export type Msg = { ok: boolean; text: string } | null;

export interface Dash {
  generated: number; scanned: number; redeemed: number; coupons: number; liveCoupons: number;
  scanRate: number; redemptionRate: number;
  recent: Array<{ scanned_at: string; coupon_code: string; coupon_status: string; coupon_expiry: string; phone: string | null }>;
  batches: Array<{ batch_id: string; created_at: string; total: number; scanned: number; redeemed: number }>;
  config: { value: number; minOrder: number; expiryDays: number };
}

export interface Order {
  id: string;
  razorpayOrderId: string | null;
  paymentId: string | null;
  status: "created" | "paid" | "failed";
  customer: {
    name: string; phone: string; address: string; pincode: string;
    buyerName?: string; buyerPhone?: string; email?: string; isGift?: boolean;
    recipientName?: string; recipientPhone?: string;
    house?: string; street?: string; landmark?: string; city?: string; state?: string;
  };
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  coupon: string | null;
  giftWrapFee?: number;
  invoiceNo?: string | null;
  source?: "online" | "whatsapp";
  fulfilmentStatus?: string;
  returnNote?: string | null;
  refundStatus?: string;
  shipmentStatus?: string | null;
  awbCode?: string | null;
  trackingUrl?: string | null;
  createdAt: string;
  paidAt: string | null;
}

export async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function orderStatusLabel(status: Order["status"]) {
  return status === "paid" ? "Paid" : status === "failed" ? "Failed" : "Awaiting payment";
}

export function StatusBadge({ status }: { status: Order["status"] }) {
  return <span className={`adm-badge adm-badge-${status}`}>{orderStatusLabel(status)}</span>;
}

export function TableState({ children }: { children: React.ReactNode }) {
  return <p className="adm-empty" role="status">{children}</p>;
}
