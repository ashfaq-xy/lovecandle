import "server-only";
import { randomUUID } from "node:crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import type { PricedOrder } from "./payments/pricing";
import { DEFAULT_STORE_SETTINGS, resolveStoreSettings } from "./round2-core";
import { DEFAULT_DELIVERY_WINDOWS, invoiceNumber, resolveDeliveryWindows, type DeliveryWindows } from "./round3-core";
import { ensureOverridesTable } from "./product-overrides";
import type { FulfilmentStatus, RefundStatus } from "./round4-core";
import { validateCheckout } from "./checkout-core";
import { logError } from "@/lib/log";

// Server-side order record. The priced snapshot (items, coupon, delivery,
// total) is saved before the Razorpay order is created, and payment
// verification + the Razorpay webhook bind to this record — never to
// items/coupon sent back by the browser. This closes coupon reuse,
// price-change verify failures and lost orders when the browser closes.

export interface CustomerDetails {
  /** Delivery identity: recipient on a gift order, buyer otherwise. */
  name: string;
  phone: string;
  /** Composed one-line delivery address (structured parts below). */
  address: string;
  pincode: string;
  giftNote?: string;
  /** Optional marketing consent (unticked by default at checkout).
   *  Order/delivery updates are necessary processing, not consent. */
  marketingConsent?: boolean;
  giftWrap?: boolean;
  // Round-6 buyer + structured address. Optional so legacy records and
  // pre-Round-6 payloads stay valid; validateCustomer always fills them.
  buyerName?: string;
  buyerPhone?: string;
  email?: string;
  isGift?: boolean;
  recipientName?: string;
  recipientPhone?: string;
  house?: string;
  street?: string;
  landmark?: string;
  city?: string;
  state?: string;
}

export interface OrderRecord {
  id: string;
  razorpayOrderId: string | null;
  paymentId: string | null;
  status: "created" | "paid" | "failed";
  source: "online" | "whatsapp";
  customer: CustomerDetails;
  lines: PricedOrder["lines"];
  subtotal: number;
  discount: number;
  delivery: number;
  deliveryConfigured: boolean;
  total: number;
  amountPaise: number;
  coupon: string | null;
  giftNote: string | null;
  giftWrapFee: number;
  invoiceNo: string | null;
  shipmentStatus: string | null;
  awbCode: string | null;
  trackingUrl: string | null;
  // Round-4 fulfilment workflow (separate from payment status).
  fulfilmentStatus: FulfilmentStatus;
  returnNote: string | null;
  refundStatus: RefundStatus;
  // Reel-8 thank-you survey (after payment only), optional.
  surveySource?: string | null;
  surveyFor?: string | null;
  createdAt: string;
  paidAt: string | null;
}

/** Short customer-facing order number, derived from the record id. */
export const orderNumberOf = (id: string) => `LC-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export function validateCustomer(raw: unknown): CustomerDetails {
  // Same rules as the checkout form (lib/checkout-core.ts), including
  // buyer/recipient and structured address; legacy payloads accepted.
  const v = validateCheckout(raw);
  if (!v.ok || !v.value) throw new OrderError(v.firstError ?? "Please check your delivery details.");
  return v.value;
}

// ---------- Store settings (admin-editable) ----------
// Delivery charge + minimum online order. Both default to 0 = not set;
// Ashfaq sets the real values in admin when he decides them.
export interface DeliverySettings {
  flatFee: number;
  freeAbove: number;
  /** True once the owner has set delivery in admin — including an
   *  explicit "free delivery" choice. Until then online payment is
   *  blocked so goods are never charged before delivery is priced. */
  configured: boolean;
}
export interface StoreSettings {
  delivery: DeliverySettings;
  minimumOrder: number;
  giftWrapFee: number; // 0 = gift wrap off, option hidden at checkout
  windows: DeliveryWindows; // dispatch + transit working days
}
// Owner decision 25 Dec 2026: temporary flat ₹100 delivery (no free-above
// threshold) until changed in admin Settings. Applies only while the DB
// has no delivery rows; any saved admin value overrides it. See
// resolveStoreSettings in lib/round2-core.ts.
const DEFAULT_STORE: StoreSettings = {
  ...DEFAULT_STORE_SETTINGS, giftWrapFee: 0, windows: DEFAULT_DELIVERY_WINDOWS,
};
const STORE_KEYS = [
  "delivery_flat_fee", "delivery_free_above", "minimum_order", "delivery_configured", "store_defaults_v2",
  "gift_wrap_fee", "dispatch_min_days", "dispatch_max_days", "transit_min_days", "transit_max_days",
];
const g = globalThis as unknown as {
  __lcStore?: StoreSettings;
  __lcOrders?: Map<string, OrderRecord>;
  __lcNewsletter?: Set<string>;
  __lcInvoiceSerial?: number;
  __lcStockApplied?: Set<string>;
};

export async function getStoreSettings(): Promise<StoreSettings> {
  if (!hasDb()) return g.__lcStore ?? DEFAULT_STORE;
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT key, value FROM store_settings WHERE key = ANY($1)", [STORE_KEYS]
    );
    const map = new Map(rows.map((r: { key: string; value: string }) => [r.key, Number(r.value)]));
    const giftWrapFee = Number(map.get("gift_wrap_fee"));
    return {
      ...resolveStoreSettings(map),
      giftWrapFee: Number.isFinite(giftWrapFee) && giftWrapFee > 0 ? giftWrapFee : 0,
      windows: map.get("store_defaults_v2") === 1 ? resolveDeliveryWindows(map) : DEFAULT_DELIVERY_WINDOWS,
    };
  } catch (e) {
    logError("[orders] store settings read failed, using default", e);
    return DEFAULT_STORE;
  }
}

export async function getDeliverySettings(): Promise<DeliverySettings> {
  return (await getStoreSettings()).delivery;
}

export async function setStoreSettings(s: StoreSettings): Promise<void> {
  if (!hasDb()) {
    if (useMemoryDb()) { g.__lcStore = s; return; }
    throw new Error("DATABASE_URL is not set");
  }
  await ensureCoreTables();
  const entries: Array<[string, string]> = [
    ["delivery_flat_fee", String(s.delivery.flatFee)],
    ["delivery_free_above", String(s.delivery.freeAbove)],
    ["minimum_order", String(s.minimumOrder)],
    ["delivery_configured", s.delivery.configured ? "1" : "0"],
    ["gift_wrap_fee", String(s.giftWrapFee)],
    ["store_defaults_v2", "1"],
    ["dispatch_min_days", String(s.windows.dispatchMin)],
    ["dispatch_max_days", String(s.windows.dispatchMax)],
    ["transit_min_days", String(s.windows.transitMin)],
    ["transit_max_days", String(s.windows.transitMax)],
  ];
  const values = entries.map((_, i) => `($${i * 2 + 1},$${i * 2 + 2})`).join(",");
  await pgPool().query(
    `INSERT INTO store_settings (key, value) VALUES ${values}
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    entries.flatMap(([k, v]) => [k, v])
  );
}

export async function setDeliverySettings(s: DeliverySettings): Promise<void> {
  const current = await getStoreSettings();
  await setStoreSettings({ ...current, delivery: s });
}

// ---------- Order lifecycle ----------
const RESERVE_MINUTES = 30;

function memoryOrders(): Map<string, OrderRecord> {
  if (!g.__lcOrders) g.__lcOrders = new Map();
  return g.__lcOrders;
}

type Row = Record<string, unknown>;
const fromRow = (r: Row): OrderRecord => ({
  id: String(r.id),
  razorpayOrderId: (r.razorpay_order_id as string) ?? null,
  paymentId: (r.payment_id as string) ?? null,
  status: r.status as OrderRecord["status"],
  source: (r.source as OrderRecord["source"]) ?? "online",
  customer: {
    name: String(r.customer_name), phone: String(r.customer_phone),
    address: String(r.customer_address), pincode: String(r.customer_pincode),
    // Round-6 columns; legacy rows fall back to the delivery identity.
    buyerName: (r.buyer_name as string) ?? String(r.customer_name),
    buyerPhone: (r.buyer_phone as string) ?? String(r.customer_phone),
    ...((r.buyer_email as string) ? { email: r.buyer_email as string } : {}),
    isGift: Boolean(r.is_gift),
    ...((r.recipient_name as string) ? { recipientName: r.recipient_name as string } : {}),
    ...((r.recipient_phone as string) ? { recipientPhone: r.recipient_phone as string } : {}),
    house: (r.addr_house as string) ?? "",
    street: (r.addr_street as string) ?? "",
    ...((r.addr_landmark as string) ? { landmark: r.addr_landmark as string } : {}),
    city: (r.addr_city as string) ?? "",
    state: (r.addr_state as string) ?? "",
  },
  lines: r.items as PricedOrder["lines"],
  subtotal: Number(r.subtotal), discount: Number(r.discount),
  delivery: Number(r.delivery),
  // Persisted at order time; legacy rows (before the column existed)
  // fall back to the old reconstruction.
  deliveryConfigured:
    r.delivery_configured === null || r.delivery_configured === undefined
      ? Number(r.delivery) > 0
      : Boolean(r.delivery_configured),
  total: Number(r.total), amountPaise: Number(r.amount_paise),
  coupon: (r.coupon as string) ?? null,
  giftNote: (r.gift_note as string) ?? null,
  giftWrapFee: Number(r.gift_wrap_fee ?? 0),
  invoiceNo: (r.invoice_no as string) ?? null,
  shipmentStatus: (r.shipment_status as string) ?? null,
  awbCode: (r.awb_code as string) ?? null,
  trackingUrl: (r.tracking_url as string) ?? null,
  fulfilmentStatus: ((r.fulfilment_status as string) ?? "new") as FulfilmentStatus,
  returnNote: (r.return_note as string) ?? null,
  refundStatus: ((r.refund_status as string) ?? "none") as RefundStatus,
  surveySource: (r.survey_source as string) ?? null,
  surveyFor: (r.survey_for as string) ?? null,
  createdAt: new Date(r.created_at as string).toISOString(),
  paidAt: r.paid_at ? new Date(r.paid_at as string).toISOString() : null,
});

/** Save the priced snapshot and atomically reserve its coupon (if any),
 *  so the same coupon cannot discount two parallel payments. */
export async function createOrderRecord(p: PricedOrder, customer: CustomerDetails): Promise<OrderRecord> {
  const rec: OrderRecord = {
    id: randomUUID(),
    razorpayOrderId: null, paymentId: null, status: "created", source: "online",
    customer, lines: p.lines, subtotal: p.subtotal, discount: p.discount,
    delivery: p.delivery, deliveryConfigured: p.deliveryConfigured,
    total: p.total, amountPaise: p.amountPaise, coupon: p.coupon,
    giftNote: customer.giftNote ?? null,
    giftWrapFee: p.giftWrapFee, invoiceNo: null,
    shipmentStatus: null, awbCode: null, trackingUrl: null,
    fulfilmentStatus: "new", returnNote: null, refundStatus: "none",
    createdAt: new Date().toISOString(), paidAt: null,
  };
  if (!hasDb()) {
    if (!useMemoryDb()) throw new OrderError("Online payment is not available yet. Please order on WhatsApp.", 503);
    memoryOrders().set(rec.id, rec);
    return rec;
  }
  await ensureCoreTables();
  const client = await pgPool().connect();
  try {
    await client.query("BEGIN");
    if (p.coupon) {
      // Retry after a cancelled/failed payment: if this coupon is still
      // reserved by an earlier unpaid order from the same customer,
      // release that reservation (and fail the stale order) so the
      // retry can use the coupon instead of being locked out for the
      // whole reservation window. A different customer's reservation,
      // or a redeemed coupon, is never touched — double-spend stays
      // impossible because the reserve below is still atomic.
      await client.query(
        `UPDATE orders SET status='failed'
         WHERE id = (SELECT reserved_order_id FROM coupons WHERE code=$1)
           AND status='created' AND customer_phone=$2 AND id <> $3`,
        [p.coupon, customer.phone, rec.id]
      );
      await client.query(
        `UPDATE coupons SET reserved_order_id=NULL, reserved_until=NULL
         WHERE code=$1 AND reserved_order_id IN
           (SELECT id FROM orders WHERE customer_phone=$2 AND status='failed')`,
        [p.coupon, customer.phone]
      );
      const r = await client.query(
        `UPDATE coupons
         SET reserved_order_id=$1, reserved_until=now() + ($2 || ' minutes')::interval
         WHERE code=$3 AND status='active' AND expiry > now()
           AND (reserved_until IS NULL OR reserved_until < now() OR reserved_order_id=$1)
         RETURNING code`,
        [rec.id, String(RESERVE_MINUTES), p.coupon]
      );
      if (!r.rowCount) {
        await client.query("ROLLBACK");
        throw new OrderError("This coupon is being used on another order right now. Please wait a few minutes and try again, or order on WhatsApp.");
      }
    }
    await client.query(
      `INSERT INTO orders (id, customer_name, customer_phone, customer_address, customer_pincode,
         items, subtotal, discount, delivery, delivery_configured, total, amount_paise, coupon, gift_note,
         marketing_consent, consent_at, gift_wrap_fee,
         buyer_name, buyer_phone, buyer_email, is_gift, recipient_name, recipient_phone,
         addr_house, addr_street, addr_landmark, addr_city, addr_state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now(),$16,
               $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)`,
      [rec.id, customer.name, customer.phone, customer.address, customer.pincode,
       JSON.stringify(p.lines), p.subtotal, p.discount, p.delivery, p.deliveryConfigured,
       p.total, p.amountPaise, p.coupon, rec.giftNote, Boolean(customer.marketingConsent), p.giftWrapFee,
       customer.buyerName ?? customer.name, customer.buyerPhone ?? customer.phone,
       customer.email ?? null, Boolean(customer.isGift),
       customer.recipientName ?? null, customer.recipientPhone ?? null,
       customer.house || null, customer.street || null, customer.landmark ?? null,
       customer.city || null, customer.state || null]
    );
    await client.query("COMMIT");
    return rec;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally { client.release(); }
}

export async function attachRazorpayOrder(id: string, razorpayOrderId: string): Promise<void> {
  if (!hasDb()) { const r = memoryOrders().get(id); if (r) r.razorpayOrderId = razorpayOrderId; return; }
  await ensureCoreTables();
  await pgPool().query("UPDATE orders SET razorpay_order_id=$2 WHERE id=$1", [id, razorpayOrderId]);
}

/** Razorpay order creation failed: release the coupon reservation. */
export async function failOrderRecord(id: string): Promise<void> {
  if (!hasDb()) { const r = memoryOrders().get(id); if (r) r.status = "failed"; return; }
  try {
    await ensureCoreTables();
    await pgPool().query("UPDATE orders SET status='failed' WHERE id=$1 AND status='created'", [id]);
    await pgPool().query(
      "UPDATE coupons SET reserved_order_id=NULL, reserved_until=NULL WHERE reserved_order_id=$1",
      [id]
    ).catch(() => {});
  } catch (e) { logError("[orders] could not fail order record", e); }
}

export async function getOrderByRazorpayId(razorpayOrderId: string): Promise<OrderRecord | null> {
  if (!hasDb()) {
    return [...memoryOrders().values()].find((r) => r.razorpayOrderId === razorpayOrderId) ?? null;
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query("SELECT * FROM orders WHERE razorpay_order_id=$1", [razorpayOrderId]);
  return rows.length ? fromRow(rows[0]) : null;
}

/** Mark an order paid exactly once and redeem its reserved coupon.
 *  Safe to call from both browser verify and the Razorpay webhook. */
export async function markOrderPaid(
  razorpayOrderId: string,
  paymentId: string,
  amountPaise: number
): Promise<{ order: OrderRecord; alreadyPaid: boolean; couponRedeemed: boolean; couponHold: boolean } | null> {
  if (!hasDb()) {
    const rec = await getOrderByRazorpayId(razorpayOrderId);
    if (!rec || rec.amountPaise !== amountPaise) return null;
    const alreadyPaid = rec.status === "paid";
    rec.status = "paid"; rec.paymentId = paymentId; rec.paidAt = rec.paidAt ?? new Date().toISOString();
    if (!alreadyPaid && !rec.invoiceNo) {
      g.__lcInvoiceSerial = (g.__lcInvoiceSerial ?? 0) + 1;
      rec.invoiceNo = invoiceNumber(new Date(), g.__lcInvoiceSerial);
    }
    return { order: rec, alreadyPaid, couponRedeemed: !alreadyPaid && Boolean(rec.coupon), couponHold: false };
  }
  await ensureCoreTables();
  await ensureOverridesTable().catch(() => {});
  const client = await pgPool().connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT * FROM orders WHERE razorpay_order_id=$1 FOR UPDATE", [razorpayOrderId]
    );
    if (!rows.length || Number(rows[0].amount_paise) !== amountPaise) {
      await client.query("ROLLBACK");
      return null;
    }
    const rec = fromRow(rows[0]);
    if (rec.status === "paid") {
      await client.query("COMMIT");
      return {
        order: rec, alreadyPaid: true, couponRedeemed: false,
        couponHold: rec.refundStatus === "pending" && rec.fulfilmentStatus === "cancelled",
      };
    }
    await client.query(
      `INSERT INTO payments (payment_id, order_id, amount_paise) VALUES ($1,$2,$3)
       ON CONFLICT (payment_id) DO NOTHING`,
      [paymentId, razorpayOrderId, amountPaise]
    );
    // Coupon single-spend gate (audit H1, 31 Dec 2026): redeem the
    // coupon atomically BEFORE this order can become a fulfilled paid
    // order. Payment completion wins over reservation — a superseded
    // 'failed' retry order that pays first redeems the coupon, and any
    // other discounted order paying after it fails this update because
    // the coupon is no longer active (or has expired). Redeem failure
    // no longer just logs: the payment is recorded, but the order is
    // held (cancelled + refund pending, no invoice/stock/shipment) for
    // the owner to refund, so one coupon can never discount two
    // fulfilled orders.
    let couponRedeemed = false;
    if (rec.coupon) {
      const r = await client.query(
        `UPDATE coupons SET status='redeemed', redeemed_at=now(),
           reserved_order_id=NULL, reserved_until=NULL
         WHERE code=$1 AND status='active' AND expiry > now()
         RETURNING code`,
        [rec.coupon]
      );
      couponRedeemed = (r.rowCount ?? 0) > 0;
      if (couponRedeemed) {
        await client.query(
          `UPDATE qr_codes SET status='redeemed', redeemed_at=now()
           WHERE id = (SELECT qr_code_id FROM coupons WHERE code=$1)`,
          [rec.coupon]
        ).catch(() => {});
      } else {
        logError("[orders] paid order coupon could not be redeemed; holding for refund");
        await client.query(
          `UPDATE orders SET status='paid', payment_id=$2, paid_at=now(),
             fulfilment_status='cancelled', refund_status='pending',
             return_note='Coupon could not be redeemed (already used or expired). Refund this payment; do not dispatch.'
           WHERE id=$1`,
          [rec.id, paymentId]
        );
        await client.query("COMMIT");
        rec.status = "paid"; rec.paymentId = paymentId; rec.paidAt = new Date().toISOString();
        rec.fulfilmentStatus = "cancelled"; rec.refundStatus = "pending";
        rec.returnNote = "Coupon could not be redeemed (already used or expired). Refund this payment; do not dispatch.";
        return { order: rec, alreadyPaid: false, couponRedeemed: false, couponHold: true };
      }
    }
    // Invoice number from the shared sequence (unique, never reused) and
    // one-time inventory decrement, both inside this transaction so a
    // verify/webhook race can never double-issue or double-decrement.
    const seq = await client.query("SELECT nextval('invoice_serial_seq') AS n");
    const invNo = invoiceNumber(new Date(), Number(seq.rows[0].n));
    await client.query(
      "UPDATE orders SET status='paid', payment_id=$2, paid_at=now(), invoice_no=COALESCE(invoice_no,$3) WHERE id=$1",
      [rec.id, paymentId, invNo]
    );
    rec.invoiceNo = rec.invoiceNo ?? invNo;
    const stockClaim = await client.query(
      "UPDATE orders SET stock_applied=true WHERE id=$1 AND stock_applied=false RETURNING id",
      [rec.id]
    );
    if (stockClaim.rowCount) {
      // Bundle lines decrement each component candle, not the bundle id.
      const expanded: Array<{ id: string; qty: number }> = [];
      for (const line of rec.lines) {
        if (line.id.startsWith("BND-")) {
          const b = await client.query("SELECT items FROM bundles WHERE id=$1", [line.id]).catch(() => null);
          const items = (b?.rows?.[0]?.items ?? []) as Array<{ id: string; qty: number }>;
          if (items.length) {
            for (const it of items) expanded.push({ id: it.id, qty: it.qty * line.qty });
            continue;
          }
        }
        expanded.push({ id: line.id, qty: line.qty });
      }
      for (const line of expanded) {
        // Only tracked counts move; untracked products keep the manual
        // in/out behaviour. Count clamps at 0 and flips stock to out.
        await client.query(
          `UPDATE product_overrides
              SET stock_qty = GREATEST(stock_qty - $2, 0),
                  stock = CASE WHEN stock_qty - $2 <= 0 THEN 'out' ELSE stock END,
                  updated_at = now()
            WHERE product_id = $1 AND stock_qty IS NOT NULL`,
          [line.id, line.qty]
        );
      }
    }
    await client.query("COMMIT");
    rec.status = "paid"; rec.paymentId = paymentId; rec.paidAt = new Date().toISOString();
    return { order: rec, alreadyPaid: false, couponRedeemed, couponHold: false };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally { client.release(); }
}

export async function listOrders(limit = 50): Promise<OrderRecord[]> {
  if (!hasDb()) {
    return [...memoryOrders().values()].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, limit);
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    "SELECT * FROM orders ORDER BY created_at DESC LIMIT $1", [limit]
  );
  return rows.map(fromRow);
}

// ---------- Newsletter ----------
export async function subscribeNewsletter(email: string, marketingConsent = false): Promise<"subscribed" | "already"> {
  const clean = email.trim().toLowerCase();
  if (!hasDb()) {
    if (!useMemoryDb()) throw new Error("DATABASE_URL is not set");
    if (!g.__lcNewsletter) g.__lcNewsletter = new Set();
    if (g.__lcNewsletter.has(clean)) return "already";
    g.__lcNewsletter.add(clean);
    return "subscribed";
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    `INSERT INTO newsletter_subscribers (email, marketing_consent, consent_at)
     VALUES ($1,$2,now())
     ON CONFLICT (email) DO UPDATE SET marketing_consent=$2, consent_at=now()
     WHERE newsletter_subscribers.marketing_consent IS DISTINCT FROM $2`,
    [clean, marketingConsent]
  );
  // rowCount 0 now means "already subscribed with the same consent".
  return (r.rowCount ?? 0) > 0 ? "subscribed" : "already";
}

// ---------- Owner notification claim ----------
// Atomically claim the one owner notification for a paid order, so the
// browser verify path and the Razorpay webhook racing each other can
// never notify twice. Release the claim if sending fails, so a later
// verify/webhook retry can try again.
const notifiedMemory = new Set<string>();

export async function claimOrderNotification(orderId: string): Promise<boolean> {
  if (!hasDb()) {
    if (notifiedMemory.has(orderId)) return false;
    notifiedMemory.add(orderId);
    return true;
  }
  try {
    await ensureCoreTables();
    const r = await pgPool().query(
      "UPDATE orders SET notified_at=now() WHERE id=$1 AND notified_at IS NULL RETURNING id",
      [orderId]
    );
    return (r.rowCount ?? 0) > 0;
  } catch (e) {
    logError("[orders] notification claim failed", e);
    return false;
  }
}

export async function releaseOrderNotification(orderId: string): Promise<void> {
  if (!hasDb()) { notifiedMemory.delete(orderId); return; }
  try {
    await ensureCoreTables();
    await pgPool().query("UPDATE orders SET notified_at=NULL WHERE id=$1", [orderId]);
  } catch (e) {
    logError("[orders] notification release failed", e);
  }
}

// ---------- WhatsApp orders ----------
// Saved with full delivery details + coupon before the customer is sent
// to WhatsApp, so the order is on record even if the tap never happens.
// The coupon is validated and its discount shown, but NOT redeemed or
// reserved here: the owner confirms on WhatsApp first, then redeems it
// in admin. That keeps one coupon from discounting two paid orders.
export interface WhatsAppOrderInput {
  lines: Array<{ id: string; name: string; qty: number; unitPrice: number | null; lineTotal: number }>;
  subtotal: number;
  discount: number;
  coupon: string | null;
  giftWrapFee?: number;
}

export async function createWhatsAppOrderRecord(
  input: WhatsAppOrderInput,
  customer: CustomerDetails
): Promise<OrderRecord> {
  const giftWrapFee = Math.max(0, input.giftWrapFee ?? 0);
  const total = Math.max(0, Math.round((input.subtotal - input.discount + giftWrapFee) * 100) / 100);
  const rec: OrderRecord = {
    id: randomUUID(),
    razorpayOrderId: null, paymentId: null, status: "created", source: "whatsapp",
    customer,
    lines: input.lines.map((l) => ({
      id: l.id, name: l.name, qty: l.qty,
      unitPrice: l.unitPrice ?? 0, lineTotal: l.lineTotal,
    })),
    subtotal: input.subtotal, discount: input.discount,
    delivery: 0, deliveryConfigured: false,
    total, amountPaise: Math.round(total * 100), coupon: input.coupon,
    giftNote: customer.giftNote ?? null,
    giftWrapFee, invoiceNo: null,
    shipmentStatus: null, awbCode: null, trackingUrl: null,
    fulfilmentStatus: "new", returnNote: null, refundStatus: "none",
    createdAt: new Date().toISOString(), paidAt: null,
  };
  if (!hasDb()) {
    if (!useMemoryDb()) throw new OrderError("Ordering is not available right now. Please message us on WhatsApp.", 503);
    memoryOrders().set(rec.id, rec);
    return rec;
  }
  await ensureCoreTables();
  await pgPool().query(
    `INSERT INTO orders (id, customer_name, customer_phone, customer_address, customer_pincode,
       items, subtotal, discount, delivery, delivery_configured, total, amount_paise, coupon, gift_note, source,
       marketing_consent, consent_at, gift_wrap_fee,
       buyer_name, buyer_phone, buyer_email, is_gift, recipient_name, recipient_phone,
       addr_house, addr_street, addr_landmark, addr_city, addr_state)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,false,$9,$10,$11,$12,'whatsapp',$13,now(),$14,
             $15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
    [rec.id, customer.name, customer.phone, customer.address, customer.pincode,
     JSON.stringify(rec.lines), rec.subtotal, rec.discount, rec.total, rec.amountPaise,
     rec.coupon, rec.giftNote, Boolean(customer.marketingConsent), giftWrapFee,
     customer.buyerName ?? customer.name, customer.buyerPhone ?? customer.phone,
     customer.email ?? null, Boolean(customer.isGift),
     customer.recipientName ?? null, customer.recipientPhone ?? null,
     customer.house || null, customer.street || null, customer.landmark ?? null,
     customer.city || null, customer.state || null]
  );
  return rec;
}

// ---------- Customer order lookup (/order-status) ----------
// Order number is LC- + first 8 hex chars of the record id. The lookup
// matches that prefix AND the exact mobile number, and returns only
// non-PII fields. Callers must answer every miss with one generic error.
export interface CustomerOrderView {
  orderNumber: string;
  status: OrderRecord["status"];
  source: OrderRecord["source"];
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  subtotal: number; discount: number; delivery: number;
  deliveryConfigured: boolean; total: number;
  giftWrapFee: number;
  invoiceNo: string | null;
  shipmentStatus: string | null;
  awbCode: string | null;
  trackingUrl: string | null;
  fulfilmentStatus: FulfilmentStatus;
  refundStatus: RefundStatus;
  createdAt: string; paidAt: string | null;
}
const toCustomerView = (r: OrderRecord): CustomerOrderView => ({
  orderNumber: orderNumberOf(r.id), status: r.status, source: r.source,
  lines: r.lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, lineTotal: l.lineTotal })),
  subtotal: r.subtotal, discount: r.discount, delivery: r.delivery,
  deliveryConfigured: r.deliveryConfigured, total: r.total,
  giftWrapFee: r.giftWrapFee, invoiceNo: r.invoiceNo,
  shipmentStatus: r.shipmentStatus, awbCode: r.awbCode, trackingUrl: r.trackingUrl,
  fulfilmentStatus: r.fulfilmentStatus, refundStatus: r.refundStatus,
  createdAt: r.createdAt, paidAt: r.paidAt,
});
export async function lookupOrderForCustomer(
  orderPrefixHex: string, phone: string
): Promise<CustomerOrderView | null> {
  if (!/^[0-9A-F]{8}$/.test(orderPrefixHex)) return null;
  if (!hasDb()) {
    const rec = [...memoryOrders().values()].find(
      (r) => r.id.replace(/-/g, "").slice(0, 8).toUpperCase() === orderPrefixHex
        && (r.customer.phone === phone || r.customer.buyerPhone === phone)
    );
    return rec ? toCustomerView(rec) : null;
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    `SELECT * FROM orders
      WHERE upper(left(replace(id,'-',''),8)) = $1 AND (customer_phone = $2 OR buyer_phone = $2)
      LIMIT 1`,
    [orderPrefixHex, phone]
  );
  return rows.length ? toCustomerView(fromRow(rows[0])) : null;
}

export async function getOrderById(id: string): Promise<OrderRecord | null> {
  if (!hasDb()) return memoryOrders().get(id) ?? null;
  await ensureCoreTables();
  const { rows } = await pgPool().query("SELECT * FROM orders WHERE id=$1", [id]);
  return rows.length ? fromRow(rows[0]) : null;
}

/** Full record for a verified customer (order number + phone). Used for
 *  receipt download and review verification; callers must not leak which
 *  half of the pair was wrong. */
export async function findOrderForCustomer(
  orderPrefixHex: string, phone: string
): Promise<OrderRecord | null> {
  if (!/^[0-9A-F]{8}$/.test(orderPrefixHex)) return null;
  if (!hasDb()) {
    return [...memoryOrders().values()].find(
      (r) => r.id.replace(/-/g, "").slice(0, 8).toUpperCase() === orderPrefixHex
        && (r.customer.phone === phone || r.customer.buyerPhone === phone)
    ) ?? null;
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    `SELECT * FROM orders
      WHERE upper(left(replace(id,'-',''),8)) = $1 AND (customer_phone = $2 OR buyer_phone = $2) LIMIT 1`,
    [orderPrefixHex, phone]
  );
  return rows.length ? fromRow(rows[0]) : null;
}

export async function saveShipment(
  orderId: string,
  shipment: { status: string; awbCode?: string | null; trackingUrl?: string | null }
): Promise<void> {
  if (!hasDb()) {
    const r = memoryOrders().get(orderId);
    if (r) {
      r.shipmentStatus = shipment.status;
      r.awbCode = shipment.awbCode ?? r.awbCode;
      r.trackingUrl = shipment.trackingUrl ?? r.trackingUrl;
    }
    return;
  }
  await ensureCoreTables();
  await pgPool().query(
    `UPDATE orders SET shipment_status=$2,
       awb_code=COALESCE($3, awb_code), tracking_url=COALESCE($4, tracking_url)
     WHERE id=$1`,
    [orderId, shipment.status, shipment.awbCode ?? null, shipment.trackingUrl ?? null]
  );
}

// ---------- Complaint tickets (contact form) ----------
export async function saveComplaintTicket(
  ticket: string, name: string, email: string, message: string
): Promise<boolean> {
  if (!hasDb()) return useMemoryDb();
  try {
    await ensureCoreTables();
    await pgPool().query(
      "INSERT INTO complaints (ticket, name, email, message) VALUES ($1,$2,$3,$4) ON CONFLICT (ticket) DO NOTHING",
      [ticket, name.slice(0, 80), email ? email.slice(0, 254) : null, message.slice(0, 2000)]
    );
    return true;
  } catch (e) {
    logError("[orders] complaint ticket save failed", e);
    return false;
  }
}

/** Save the optional thank-you survey answers on a PAID order only.
 *  The caller verifies order number + phone first; unpaid orders are
 *  refused here too so the survey can never attach before payment. */
export async function saveOrderSurvey(
  orderId: string, source: string | null, boughtFor: string | null
): Promise<boolean> {
  if (!hasDb()) {
    if (!useMemoryDb()) return false;
    const r = memoryOrders().get(orderId);
    if (!r || r.status !== "paid") return false;
    r.surveySource = source ?? r.surveySource ?? null;
    r.surveyFor = boughtFor ?? r.surveyFor ?? null;
    return true;
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    `UPDATE orders SET survey_source = COALESCE($2, survey_source),
       survey_for = COALESCE($3, survey_for), survey_at = now()
     WHERE id = $1 AND status = 'paid'`,
    [orderId, source, boughtFor]
  );
  return (r.rowCount ?? 0) > 0;
}
