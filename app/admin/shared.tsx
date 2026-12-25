"use client";
import { pageSlice } from "@/lib/reel32-core";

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

// Admin API helper: a 401 means the session has expired (or was
// invalidated), so say that plainly and send the owner back to the
// sign-in form instead of a generic "could not load" error.
export function handleAdmin401(status: number): boolean {
  if (status !== 401 || typeof window === "undefined") return false;
  try { sessionStorage.setItem("lc-admin-expired", "1"); } catch {}
  window.location.href = "/admin";
  return true;
}

export async function adminFetch(url: string, init?: RequestInit): Promise<Response> {
  // Every admin call times out instead of hanging the dashboard forever.
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), ...init });
  handleAdmin401(r.status);
  return r;
}

export async function post(url: string, body: unknown) {
  const r = await adminFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.status === 401) return { ok: false, message: "Your session has expired. Please sign in again." };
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

/** Skeleton rows while an admin list loads, so the page keeps its shape
 *  instead of jumping when the table arrives. */
export function TableSkeleton({ label }: { label: string }) {
  return (
    <div className="adm-skeleton" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="adm-skeleton-row" aria-hidden="true">
          <span className="adm-skeleton-bar" style={{ width: "22%" }} />
          <span className="adm-skeleton-bar" style={{ width: "34%" }} />
          <span className="adm-skeleton-bar" style={{ width: "18%" }} />
          <span className="adm-skeleton-bar" style={{ width: "12%" }} />
        </div>
      ))}
    </div>
  );
}

/** Previous/Next pager for long admin lists (orders, customers). */
export function Pagination({ total, page, perPage, onPage, noun }: {
  total: number; page: number; perPage: number; onPage: (p: number) => void; noun: string;
}) {
  const s = pageSlice(new Array(total), page, perPage);
  if (s.pageCount <= 1) {
    return total > 0 ? <p className="adm-pager-note">Showing all {total} {noun}.</p> : null;
  }
  return (
    <nav className="adm-pager" aria-label={`${noun} pages`}>
      <button type="button" className="btn btn-sm" disabled={s.page <= 1}
        onClick={() => onPage(s.page - 1)}>Previous</button>
      <span role="status">Showing {s.start}–{s.end} of {total} {noun} · Page {s.page} of {s.pageCount}</span>
      <button type="button" className="btn btn-sm" disabled={s.page >= s.pageCount}
        onClick={() => onPage(s.page + 1)}>Next</button>
    </nav>
  );
}
