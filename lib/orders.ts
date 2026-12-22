import "server-only";
import { randomUUID } from "node:crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import type { PricedOrder } from "./payments/pricing";

// Server-side order record. The priced snapshot (items, coupon, delivery,
// total) is saved before the Razorpay order is created, and payment
// verification + the Razorpay webhook bind to this record — never to
// items/coupon sent back by the browser. This closes coupon reuse,
// price-change verify failures and lost orders when the browser closes.

export interface CustomerDetails {
  name: string;
  phone: string;
  address: string;
  pincode: string;
}

export interface OrderRecord {
  id: string;
  razorpayOrderId: string | null;
  paymentId: string | null;
  status: "created" | "paid" | "failed";
  customer: CustomerDetails;
  lines: PricedOrder["lines"];
  subtotal: number;
  discount: number;
  delivery: number;
  deliveryConfigured: boolean;
  total: number;
  amountPaise: number;
  coupon: string | null;
  createdAt: string;
  paidAt: string | null;
}

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export function validateCustomer(raw: unknown): CustomerDetails {
  const c = (raw ?? {}) as Record<string, unknown>;
  const name = typeof c.name === "string" ? c.name.trim().replace(/\s+/g, " ") : "";
  const phoneRaw = typeof c.phone === "string" ? c.phone.replace(/[\s-]/g, "") : "";
  const phone = phoneRaw.replace(/^\+91/, "").replace(/^91(?=[6-9]\d{9}$)/, "");
  const address = typeof c.address === "string" ? c.address.trim().replace(/\s+/g, " ") : "";
  const pincode = typeof c.pincode === "string" ? c.pincode.trim() : "";
  if (name.length < 2 || name.length > 80) throw new OrderError("Please enter your full name for delivery.");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new OrderError("Please enter a valid 10-digit mobile number.");
  if (address.length < 10 || address.length > 300) throw new OrderError("Please enter your full delivery address.");
  if (!/^[1-9]\d{5}$/.test(pincode)) throw new OrderError("Please enter a valid 6-digit PIN code.");
  return { name, phone, address, pincode };
}

// ---------- Delivery settings (admin-editable) ----------
export interface DeliverySettings { flatFee: number; freeAbove: number; }
const DEFAULT_DELIVERY: DeliverySettings = { flatFee: 0, freeAbove: 0 };
const g = globalThis as unknown as {
  __lcDelivery?: DeliverySettings;
  __lcOrders?: Map<string, OrderRecord>;
  __lcNewsletter?: Set<string>;
};

export async function getDeliverySettings(): Promise<DeliverySettings> {
  if (!hasDb()) return g.__lcDelivery ?? DEFAULT_DELIVERY;
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT key, value FROM store_settings WHERE key IN ('delivery_flat_fee','delivery_free_above')"
    );
    const map = new Map(rows.map((r: { key: string; value: string }) => [r.key, Number(r.value)]));
    const flatFee = map.get("delivery_flat_fee");
    const freeAbove = map.get("delivery_free_above");
    return {
      flatFee: Number.isFinite(flatFee) && (flatFee as number) >= 0 ? (flatFee as number) : 0,
      freeAbove: Number.isFinite(freeAbove) && (freeAbove as number) >= 0 ? (freeAbove as number) : 0,
    };
  } catch (e) {
    console.error("[orders] delivery settings read failed, using default", e);
    return DEFAULT_DELIVERY;
  }
}

export async function setDeliverySettings(s: DeliverySettings): Promise<void> {
  if (!hasDb()) {
    if (useMemoryDb()) { g.__lcDelivery = s; return; }
    throw new Error("DATABASE_URL is not set");
  }
  await ensureCoreTables();
  await pgPool().query(
    `INSERT INTO store_settings (key, value) VALUES ('delivery_flat_fee',$1),('delivery_free_above',$2)
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    [String(s.flatFee), String(s.freeAbove)]
  );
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
  customer: {
    name: String(r.customer_name), phone: String(r.customer_phone),
    address: String(r.customer_address), pincode: String(r.customer_pincode),
  },
  lines: r.items as PricedOrder["lines"],
  subtotal: Number(r.subtotal), discount: Number(r.discount),
  delivery: Number(r.delivery),
  // A stored delivery of 0 with a paid total means either free delivery
  // was configured or it was not set yet; the snapshot total is what
  // matters, and the admin list shows the amounts as charged.
  deliveryConfigured: Number(r.delivery) > 0,
  total: Number(r.total), amountPaise: Number(r.amount_paise),
  coupon: (r.coupon as string) ?? null,
  createdAt: new Date(r.created_at as string).toISOString(),
  paidAt: r.paid_at ? new Date(r.paid_at as string).toISOString() : null,
});

/** Save the priced snapshot and atomically reserve its coupon (if any),
 *  so the same coupon cannot discount two parallel payments. */
export async function createOrderRecord(p: PricedOrder, customer: CustomerDetails): Promise<OrderRecord> {
  const rec: OrderRecord = {
    id: randomUUID(),
    razorpayOrderId: null, paymentId: null, status: "created",
    customer, lines: p.lines, subtotal: p.subtotal, discount: p.discount,
    delivery: p.delivery, deliveryConfigured: p.deliveryConfigured,
    total: p.total, amountPaise: p.amountPaise, coupon: p.coupon,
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
         items, subtotal, discount, delivery, total, amount_paise, coupon)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [rec.id, customer.name, customer.phone, customer.address, customer.pincode,
       JSON.stringify(p.lines), p.subtotal, p.discount, p.delivery, p.total, p.amountPaise, p.coupon]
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
  } catch (e) { console.error("[orders] could not fail order record", e); }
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
): Promise<{ order: OrderRecord; alreadyPaid: boolean; couponRedeemed: boolean } | null> {
  if (!hasDb()) {
    const rec = await getOrderByRazorpayId(razorpayOrderId);
    if (!rec || rec.amountPaise !== amountPaise) return null;
    const alreadyPaid = rec.status === "paid";
    rec.status = "paid"; rec.paymentId = paymentId; rec.paidAt = rec.paidAt ?? new Date().toISOString();
    return { order: rec, alreadyPaid, couponRedeemed: !alreadyPaid && Boolean(rec.coupon) };
  }
  await ensureCoreTables();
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
      return { order: rec, alreadyPaid: true, couponRedeemed: false };
    }
    await client.query(
      `INSERT INTO payments (payment_id, order_id, amount_paise) VALUES ($1,$2,$3)
       ON CONFLICT (payment_id) DO NOTHING`,
      [paymentId, razorpayOrderId, amountPaise]
    );
    await client.query(
      "UPDATE orders SET status='paid', payment_id=$2, paid_at=now() WHERE id=$1",
      [rec.id, paymentId]
    );
    let couponRedeemed = false;
    if (rec.coupon) {
      // Redeem only the coupon reserved for THIS order (or, if the
      // reservation expired while paying, the same coupon while it is
      // still active and not reserved by a different live order).
      const r = await client.query(
        `UPDATE coupons SET status='redeemed', redeemed_at=now(),
           reserved_order_id=NULL, reserved_until=NULL
         WHERE code=$1 AND status='active'
           AND (reserved_order_id=$2 OR reserved_until IS NULL OR reserved_until < now())
         RETURNING code`,
        [rec.coupon, rec.id]
      );
      couponRedeemed = (r.rowCount ?? 0) > 0;
      if (couponRedeemed) {
        await client.query(
          `UPDATE qr_codes SET status='redeemed', redeemed_at=now()
           WHERE id = (SELECT qr_code_id FROM coupons WHERE code=$1)`,
          [rec.coupon]
        ).catch(() => {});
      } else {
        console.error("[orders] paid order coupon could not be redeemed", rec.id, rec.coupon);
      }
    }
    await client.query("COMMIT");
    rec.status = "paid"; rec.paymentId = paymentId; rec.paidAt = new Date().toISOString();
    return { order: rec, alreadyPaid: false, couponRedeemed };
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
export async function subscribeNewsletter(email: string): Promise<"subscribed" | "already"> {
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
    "INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING",
    [clean]
  );
  return (r.rowCount ?? 0) > 0 ? "subscribed" : "already";
}
