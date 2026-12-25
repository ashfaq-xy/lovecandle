import "server-only";
import { store, type CouponRow } from "./db";
import { hashCode, newCouponCode, newQrCode, verifyClaimToken } from "./crypto";
import { loyaltyConfig } from "./config";
import { listOrders } from "@/lib/orders";
import { lookupPinCode, pinAreaLabel } from "@/lib/pincode";

export interface CouponDTO { code: string; value: number; minOrder: number; expiry: string; expiryLabel: string; redeemedAtLabel: string | null; }
export type RewardView =
  | { kind: "coupon"; coupon: CouponDTO; fresh: boolean }
  | { kind: "already" } | { kind: "invalid" } | { kind: "redeemed" } | { kind: "expired" };

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
const dto = (c: CouponRow): CouponDTO => ({
  code: c.code, value: c.value, minOrder: c.min_order, expiry: c.expiry,
  expiryLabel: dateLabel(c.expiry),
  redeemedAtLabel: c.redeemed_at ? dateLabel(c.redeemed_at) : null,
});
const isExpired = (c: CouponRow) => c.status === "expired" || new Date(c.expiry) < new Date();

/** Claim (or re-show) the coupon for a QR code. Returns the view + whether to set the claim cookie. */
export async function claimReward(rawCode: string, claimCookie: string | undefined): Promise<{ view: RewardView; setCookieFor?: string }> {
  const hash = hashCode(rawCode);
  const result = await store().claim(hash, newCouponCode);
  if (result.kind === "invalid") return { view: { kind: "invalid" } };
  if (result.kind === "redeemed") return { view: { kind: "redeemed" } };
  const coupon = result.coupon;
  if (!coupon) return { view: { kind: "invalid" } };
  if (coupon.status === "redeemed") return { view: { kind: "redeemed" } };
  if (isExpired(coupon)) return { view: { kind: "expired" } };
  if (result.kind === "claimed") return { view: { kind: "coupon", coupon: dto(coupon), fresh: true }, setCookieFor: hash };
  // already scanned: only the original scanner (signed cookie) sees the coupon again
  if (verifyClaimToken(claimCookie, hash)) return { view: { kind: "coupon", coupon: dto(coupon), fresh: false } };
  return { view: { kind: "already" } };
}

export async function savePhone(
  rawCode: string, phone: string, consent: boolean, claimCookie: string | undefined
): Promise<boolean> {
  if (!consent) return false; // no consent, no storage
  const hash = hashCode(rawCode);
  // Only the browser that claimed this card (signed cookie) may attach a
  // number to it — holding the printed code alone is not enough.
  if (!verifyClaimToken(claimCookie, hash)) return false;
  const coupon = await store().couponForQr(hash);
  if (!coupon) return false;
  return store().saveCustomer(hash, phone.replace(/[\s-]/g, "").replace(/^\+91/, ""), true);
}

// ---------- Admin ----------
export async function generateBatch(count: number): Promise<{ batchId: string; codes: string[] }> {
  const batchId = `batch-${new Date().toISOString().slice(0, 10)}-${newQrCode().slice(0, 6)}`;
  const codes: string[] = [];
  const seen = new Set<string>();
  while (codes.length < count) { const c = newQrCode(); if (!seen.has(c)) { seen.add(c); codes.push(c); } }
  await store().createBatch(codes.map(hashCode), batchId);
  await store().audit("batch_generated", batchId);
  return { batchId, codes };
}

export type VerifyResult =
  | { status: "valid"; coupon: CouponDTO }
  | { status: "redeemed" | "expired"; coupon: CouponDTO }
  | { status: "not_found" };

export async function verifyCoupon(code: string): Promise<VerifyResult> {
  let c = await store().couponByCode(code);
  if (!c) c = await store().couponForQr(hashCode(code.trim().toUpperCase()));
  await store().audit("verify", hashCode(code).slice(0, 16)); // hashed: raw codes stay out of logs
  if (!c) return { status: "not_found" };
  if (c.status === "redeemed") return { status: "redeemed", coupon: dto(c) };
  if (isExpired(c)) return { status: "expired", coupon: dto(c) };
  return { status: "valid", coupon: dto(c) };
}

export async function redeemCoupon(code: string) {
  let target = code;
  if (!(await store().couponByCode(code))) {
    const byCard = await store().couponForQr(hashCode(code.trim().toUpperCase()));
    if (byCard) target = byCard.code;
  }
  const r = await store().redeem(target);
  await store().audit("redeem", hashCode(code).slice(0, 16));
  return r;
}

export async function dashboard() {
  const s = await store().stats();
  const recent = await store().recentScans(20);
  const batches = await store().batches(20);
  return {
    ...s,
    scanRate: s.generated ? Math.round((s.scanned / s.generated) * 100) : 0,
    redemptionRate: s.coupons ? Math.round((s.redeemed / s.coupons) * 100) : 0,
    recent,
    batches,
    config: { value: loyaltyConfig.couponValue, minOrder: loyaltyConfig.couponMinOrder, expiryDays: loyaltyConfig.couponExpiryDays },
  };
}

export async function customersCsv(): Promise<string> {
  const [customers, orders] = await Promise.all([
    store().consentedCustomers(),
    listOrders(10000),
  ]);
  // Quote every field; neutralise spreadsheet formula injection in
  // customer-typed text (name/address) with a leading apostrophe.
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const header =
    "phone,consent,created_at,name,address,pincode,buyer_name,buyer_phone,buyer_email,is_gift,house,street,landmark,city,state,order_id,items,subtotal,discount,delivery_charge,total,payment_status,coupon,order_date,paid_at";
  const byPhone = new Map(customers.map((c) => [c.phone, c]));
  const orderedPhones = new Set<string>();
  const lines = [header];
  // One row per order, with the delivery details captured at checkout.
  for (const o of orders) {
    orderedPhones.add(o.customer.phone);
    const c = byPhone.get(o.customer.phone);
    lines.push(
      [
        o.customer.phone,
        c ? c.consent : "",
        c ? new Date(c.created_at).toISOString() : "",
        o.customer.name,
        o.customer.address,
        o.customer.pincode,
        o.customer.buyerName ?? o.customer.name,
        o.customer.buyerPhone ?? o.customer.phone,
        o.customer.email ?? "",
        o.customer.isGift ? "yes" : "no",
        o.customer.house ?? "",
        o.customer.street ?? "",
        o.customer.landmark ?? "",
        o.customer.city ?? "",
        o.customer.state ?? "",
        o.id,
        o.lines.map((l) => `${l.name} x${l.qty}`).join("; "),
        o.subtotal,
        o.discount,
        o.delivery,
        o.total,
        o.status,
        o.coupon ?? "",
        o.createdAt,
        o.paidAt ?? "",
      ].map(esc).join(",")
    );
  }
  // Consented customers who have not ordered yet: delivery fields blank.
  for (const c of customers) {
    if (orderedPhones.has(c.phone)) continue;
    lines.push(
      [c.phone, c.consent, new Date(c.created_at).toISOString(), "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]
        .map(esc).join(",")
    );
  }
  return lines.join("\n");
}

export async function customersList() {
  const [customers, orders] = await Promise.all([store().consentedCustomers(), listOrders(10000)]);
  const byPhone = new Map<string, { name: string; phone: string; address: string; pincode: string; orders: number; total: number; paidTotal: number; unpaidTotal: number; lastOrder: string | null; consent: boolean }>();
  for (const o of orders) { // newest first, so first sighting is the latest delivery details
    const row = byPhone.get(o.customer.phone) ?? { ...o.customer, orders: 0, total: 0, paidTotal: 0, unpaidTotal: 0, lastOrder: o.createdAt, consent: false };
    row.orders++; row.total += o.total;
    if (o.status === "paid") row.paidTotal += o.total; else row.unpaidTotal += o.total;
    byPhone.set(o.customer.phone, row);
  }
  for (const c of customers) {
    const row = byPhone.get(c.phone);
    if (row) row.consent = true;
    else byPhone.set(c.phone, { name: "", phone: c.phone, address: "", pincode: "", orders: 0, total: 0, paidTotal: 0, unpaidTotal: 0, lastOrder: null, consent: true });
  }
  const rows = [...byPhone.values()].sort((a, b) => (b.lastOrder ?? "") > (a.lastOrder ?? "") ? 1 : -1);
  // Show where each PIN code belongs (area, district, state) beside it.
  const pins = [...new Set(rows.map((r) => r.pincode).filter(Boolean))];
  const areas = new Map(await Promise.all(pins.map(async (pin) =>
    [pin, pinAreaLabel(await lookupPinCode(pin))] as const)));
  return rows.map((r) => ({ ...r, pinArea: areas.get(r.pincode) ?? "" }));
}

export const deleteCustomer = (phone: string) => store().deleteCustomer(phone.replace(/[\s-]/g, "").replace(/^\+91/, ""));
