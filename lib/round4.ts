import "server-only";
import { randomUUID } from "node:crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import { listOrders, orderNumberOf, type OrderRecord } from "./orders";
import { getProducts } from "./products-server";
import { displayName, products as baseProducts } from "./products";
import { logError } from "@/lib/log";
import { surveyCounts } from "./reel8-core";
import {
  canTransition, computeAnalytics, gstRegisterRows, scrubSecrets,
  toCsv, validateBundle, whatsappLink, whatsappUpdateMessage,
  type BundleInput, type BundleItem, type FulfilmentStatus, type RefundStatus,
} from "./round4-core";

// Round-4 server layer: fulfilment workflow, bundles, notify-me
// waitlist, analytics and exports. Memory fallbacks mirror the rest of
// the app for local development / the local E2E suite only.

export interface Bundle {
  id: string; name: string; description: string; price: number;
  items: BundleItem[]; active: boolean; createdAt: string;
}
export interface WaitlistEntry {
  id: number; productId: string; productName: string; phone: string;
  createdAt: string; notifiedAt: string | null; whatsapp: string;
}

const g = globalThis as unknown as {
  __lcBundles?: Map<string, Bundle>;
  __lcWaitlist?: WaitlistEntry[];
};
const memoryBundles = () => (g.__lcBundles ??= new Map());
const memoryWaitlist = () => (g.__lcWaitlist ??= []);

/* ---------- Fulfilment workflow ---------- */
export async function setFulfilment(
  ids: string[], to: FulfilmentStatus,
  opts: { returnNote?: string; refundStatus?: RefundStatus } = {}
): Promise<{ updated: string[]; skipped: Array<{ id: string; reason: string }> }> {
  const orders = await listOrders(500);
  const updated: string[] = [];
  const skipped: Array<{ id: string; reason: string }> = [];
  for (const id of ids.slice(0, 100)) {
    const o = orders.find((x) => x.id === id);
    if (!o) { skipped.push({ id, reason: "Order not found." }); continue; }
    if (!canTransition(o.fulfilmentStatus, to)) {
      skipped.push({ id, reason: `${orderNumberOf(id)} is ${o.fulfilmentStatus} and cannot move to ${to}.` });
      continue;
    }
    if (!hasDb()) {
      if (!useMemoryDb()) throw new Error("DATABASE_URL is not set");
      o.fulfilmentStatus = to;
      if (opts.returnNote !== undefined) o.returnNote = opts.returnNote || null;
      if (opts.refundStatus) o.refundStatus = opts.refundStatus;
    } else {
      await ensureCoreTables();
      await pgPool().query(
        `UPDATE orders SET fulfilment_status=$2, fulfilment_updated_at=now(),
           return_note=COALESCE($3, return_note),
           refund_status=COALESCE($4, refund_status)
         WHERE id=$1`,
        [id, to, opts.returnNote ?? null, opts.refundStatus ?? null]
      );
    }
    updated.push(id);
  }
  return { updated, skipped };
}

/* ---------- Bundles ---------- */
const bundleFromRow = (r: Record<string, unknown>): Bundle => ({
  id: String(r.id), name: String(r.name), description: String(r.description ?? ""),
  price: Number(r.price), items: r.items as BundleItem[],
  active: Boolean(r.active),
  createdAt: new Date(r.created_at as string).toISOString(),
});

export async function listBundles(activeOnly = false): Promise<Bundle[]> {
  if (!hasDb()) {
    return [...memoryBundles().values()].filter((b) => !activeOnly || b.active);
  }
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      `SELECT * FROM bundles ${activeOnly ? "WHERE active" : ""} ORDER BY created_at DESC`
    );
    return rows.map(bundleFromRow);
  } catch (e) {
    logError("[round4] bundle read failed", e);
    return [];
  }
}

export async function saveBundle(
  raw: unknown, id?: string
): Promise<{ ok: true; bundle: Bundle } | { ok: false; message: string }> {
  const v = validateBundle(raw, new Set(baseProducts.map((p) => p.id)));
  if (!v.ok) return v;
  const active = (raw as { active?: unknown })?.active !== false;
  const bundle: Bundle = {
    id: id && id.startsWith("BND-") ? id : `BND-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    ...v.bundle, active, createdAt: new Date().toISOString(),
  };
  if (!hasDb()) {
    if (!useMemoryDb()) return { ok: false, message: "Database is not available right now." };
    memoryBundles().set(bundle.id, bundle);
    return { ok: true, bundle };
  }
  await ensureCoreTables();
  await pgPool().query(
    `INSERT INTO bundles (id, name, description, price, items, active)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET name=$2, description=$3, price=$4,
       items=$5, active=$6, updated_at=now()`,
    [bundle.id, bundle.name, bundle.description, bundle.price,
     JSON.stringify(bundle.items), bundle.active]
  );
  return { ok: true, bundle };
}

export async function deleteBundle(id: string): Promise<boolean> {
  if (!hasDb()) return memoryBundles().delete(id);
  await ensureCoreTables();
  const r = await pgPool().query("DELETE FROM bundles WHERE id=$1", [id]);
  return (r.rowCount ?? 0) > 0;
}

/* ---------- Notify-me waitlist ---------- */
export async function joinWaitlist(productId: string, phone: string): Promise<"joined" | "already"> {
  if (!hasDb()) {
    if (!useMemoryDb()) throw new Error("DATABASE_URL is not set");
    const list = memoryWaitlist();
    if (list.some((w) => w.productId === productId && w.phone === phone)) return "already";
    list.push({
      id: list.length + 1, productId, productName: productId, phone,
      createdAt: new Date().toISOString(), notifiedAt: null, whatsapp: "",
    });
    return "joined";
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    `INSERT INTO waitlist (product_id, phone, consent) VALUES ($1,$2,true)
     ON CONFLICT (product_id, phone) DO NOTHING`,
    [productId, phone]
  );
  return (r.rowCount ?? 0) > 0 ? "joined" : "already";
}

export async function listWaitlist(): Promise<WaitlistEntry[]> {
  const nameOf = (id: string) =>
    displayName(baseProducts.find((p) => p.id === id) ?? ({ name: id } as never));
  const withLink = (w: Omit<WaitlistEntry, "whatsapp" | "productName">): WaitlistEntry => ({
    ...w, productName: nameOf(w.productId),
    whatsapp: whatsappLink(w.phone, whatsappUpdateMessage("waitlist", {
      orderNumber: "", customerName: "", total: 0, productName: nameOf(w.productId),
    })),
  });
  if (!hasDb()) return memoryWaitlist().map(withLink);
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    "SELECT * FROM waitlist ORDER BY created_at DESC LIMIT 500"
  );
  return rows.map((r: Record<string, unknown>) => withLink({
    id: Number(r.id), productId: String(r.product_id), phone: String(r.phone),
    createdAt: new Date(r.created_at as string).toISOString(),
    notifiedAt: r.notified_at ? new Date(r.notified_at as string).toISOString() : null,
  }));
}

export async function markWaitlistNotified(id: number): Promise<boolean> {
  if (!hasDb()) {
    const w = memoryWaitlist().find((x) => x.id === id);
    if (w) w.notifiedAt = new Date().toISOString();
    return Boolean(w);
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    "UPDATE waitlist SET notified_at=now() WHERE id=$1", [id]
  );
  return (r.rowCount ?? 0) > 0;
}

/* ---------- Analytics + exports ---------- */
const analyticsShape = (o: OrderRecord) => ({
  status: o.status, source: o.source, fulfilmentStatus: o.fulfilmentStatus,
  customerPhone: o.customer.phone, total: o.total, discount: o.discount,
  coupon: o.coupon, createdAt: o.createdAt, paidAt: o.paidAt, lines: o.lines,
});

export async function adminAnalytics() {
  const [orders, catalogue] = await Promise.all([listOrders(1000), getProducts()]);
  const a = computeAnalytics(orders.map(analyticsShape));
  const lowStock = catalogue
    .filter((p) => p.stockQty != null && p.stockQty <= 5)
    .map((p) => ({ id: p.id, name: displayName(p), stockQty: p.stockQty }));
  const survey = surveyCounts(orders.map((o) => ({
    source: o.surveySource ?? null, boughtFor: o.surveyFor ?? null,
  })));
  return { ...a, lowStock, orderCount: orders.length, survey };
}

export async function gstRegisterCsv(month: string): Promise<string> {
  const orders = await listOrders(5000);
  return toCsv(gstRegisterRows(orders.map((o) => ({
    invoiceNo: o.invoiceNo, orderNumber: orderNumberOf(o.id),
    paidAt: o.paidAt, createdAt: o.createdAt, customerName: o.customer.name,
    pincode: o.customer.pincode, subtotal: o.subtotal, discount: o.discount,
    giftWrapFee: o.giftWrapFee, delivery: o.delivery, total: o.total,
    status: o.status,
  })), month));
}

/** Full backup export from allow-listed fields only (no secrets, no
 *  coupon/QR hashes), scrubbed again before it leaves. */
export async function backupExport() {
  const [orders, catalogue, bundles, waitlist] = await Promise.all([
    listOrders(5000), getProducts(), listBundles(), listWaitlist(),
  ]);
  let customers: unknown[] = [];
  let coupons: unknown[] = [];
  let settings: unknown[] = [];
  if (hasDb()) {
    await ensureCoreTables();
    const q = pgPool();
    customers = (await q.query(
      "SELECT phone, consent, created_at FROM customers ORDER BY created_at DESC LIMIT 5000"
    ).catch(() => ({ rows: [] }))).rows;
    coupons = (await q.query(
      "SELECT code, value, min_order, expiry, status, created_at, redeemed_at FROM coupons ORDER BY created_at DESC LIMIT 5000"
    ).catch(() => ({ rows: [] }))).rows;
    settings = (await q.query(
      "SELECT key, value, updated_at FROM store_settings ORDER BY key"
    ).catch(() => ({ rows: [] }))).rows;
  }
  return scrubSecrets({
    exportedAt: new Date().toISOString(),
    orders: orders.map((o) => ({
      id: o.id, orderNumber: orderNumberOf(o.id), status: o.status, source: o.source,
      fulfilmentStatus: o.fulfilmentStatus, refundStatus: o.refundStatus,
      returnNote: o.returnNote, customer: o.customer, lines: o.lines,
      subtotal: o.subtotal, discount: o.discount, delivery: o.delivery,
      giftWrapFee: o.giftWrapFee, total: o.total, coupon: o.coupon,
      invoiceNo: o.invoiceNo, paymentId: o.paymentId,
      createdAt: o.createdAt, paidAt: o.paidAt,
    })),
    products: catalogue.map((p) => ({
      id: p.id, name: displayName(p), price: p.price,
      originalPrice: p.originalPrice, stock: p.stock, stockQty: p.stockQty ?? null,
      fragranceNotes: p.fragranceNotes ?? null,
    })),
    bundles, waitlist: waitlist.map(({ whatsapp, ...w }) => w),
    customers, coupons, settings,
  }) as Record<string, unknown>;
}

export function backupCsv(data: Record<string, unknown>): string {
  const orders = (data.orders ?? []) as Array<Record<string, unknown>>;
  const rows: unknown[][] = [[
    "Order No", "Date", "Status", "Fulfilment", "Source", "Customer", "Phone",
    "Buyer", "Buyer Phone", "Buyer Email", "Gift", "Address", "PIN Code",
    "Items", "Subtotal", "Discount", "Delivery", "Gift Wrap",
    "Total", "Coupon", "Invoice No", "Payment ID",
  ]];
  for (const o of orders) {
    const c = o.customer as { name: string; phone: string; pincode: string; address?: string; buyerName?: string; buyerPhone?: string; email?: string; isGift?: boolean };
    const lines = o.lines as Array<{ name: string; qty: number }>;
    rows.push([
      o.orderNumber, String(o.createdAt).slice(0, 10), o.status, o.fulfilmentStatus,
      o.source, c.name, c.phone, c.buyerName ?? c.name, c.buyerPhone ?? c.phone,
      c.email ?? "", c.isGift ? "Yes" : "No", c.address ?? "", c.pincode,
      lines.map((l) => `${l.name} x ${l.qty}`).join("; "),
      o.subtotal, o.discount, o.delivery, o.giftWrapFee, o.total,
      o.coupon ?? "", o.invoiceNo ?? "", o.paymentId ?? "",
    ]);
  }
  return toCsv(rows);
}
