import "server-only";
import { randomUUID } from "node:crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import { ratingSummary } from "./round3-core";
import { logError } from "@/lib/log";

// Customer reviews: written only against a real order (order number +
// phone verified in the API route), held as "pending" until the owner
// approves them in admin. Only approved reviews ever reach a product
// page. There are no seeded or sample reviews anywhere.

export interface Review {
  id: string;
  orderId: string;
  productId: string;
  rating: number;
  body: string;
  customerName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  /** True when a customer photo is attached. The photo itself is only
   *  ever served by the photo routes, never inside review lists. */
  hasPhoto: boolean;
}

const g = globalThis as unknown as {
  __lcReviews?: Review[];
  __lcReviewPhotos?: Map<string, Buffer>;
};
const memoryPhotos = () => (g.__lcReviewPhotos ??= new Map());
const memory = () => (g.__lcReviews ??= []);

type Row = Record<string, unknown>;
const fromRow = (r: Row): Review => ({
  id: String(r.id),
  orderId: String(r.order_id),
  productId: String(r.product_id),
  rating: Number(r.rating),
  body: String(r.body),
  customerName: String(r.customer_name),
  status: r.status as Review["status"],
  createdAt: new Date(r.created_at as string).toISOString(),
  hasPhoto: Boolean(r.has_photo),
});

export async function createReview(input: {
  orderId: string; productId: string; rating: number; body: string; name: string;
  /** Already-processed safe JPEG copy (see lib/review-photo.ts). */
  photo?: Buffer | null;
}): Promise<"created" | "duplicate"> {
  const rec: Review = {
    id: randomUUID(), orderId: input.orderId, productId: input.productId,
    rating: input.rating, body: input.body, customerName: input.name,
    status: "pending", createdAt: new Date().toISOString(),
    hasPhoto: Boolean(input.photo),
  };
  if (!hasDb()) {
    if (!useMemoryDb()) throw new Error("DATABASE_URL is not set");
    if (memory().some((r) => r.orderId === rec.orderId && r.productId === rec.productId))
      return "duplicate";
    memory().push(rec);
    if (input.photo) memoryPhotos().set(rec.id, input.photo);
    return "created";
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    `INSERT INTO reviews (id, order_id, product_id, rating, body, customer_name, photo)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (order_id, product_id) DO NOTHING RETURNING id`,
    [rec.id, rec.orderId, rec.productId, rec.rating, rec.body, rec.customerName, input.photo ?? null]
  );
  return r.rowCount ? "created" : "duplicate";
}

export async function approvedReviews(productId: string): Promise<{
  reviews: Review[]; count: number; average: number;
}> {
  let list: Review[] = [];
  if (!hasDb()) {
    list = memory().filter((r) => r.productId === productId && r.status === "approved");
  } else {
    try {
      await ensureCoreTables();
      const { rows } = await pgPool().query(
        `SELECT id, order_id, product_id, rating, body, customer_name, status, created_at, (photo IS NOT NULL) AS has_photo FROM reviews WHERE product_id=$1 AND status='approved'
         ORDER BY created_at DESC LIMIT 50`,
        [productId]
      );
      list = rows.map(fromRow);
    } catch (e) {
      logError("[reviews] read failed", e);
      list = [];
    }
  }
  const { count, average } = ratingSummary(list.map((r) => r.rating));
  return { reviews: list, count, average };
}

export async function listReviews(limit = 100): Promise<Review[]> {
  if (!hasDb()) {
    return [...memory()].sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)).slice(0, limit);
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    "SELECT id, order_id, product_id, rating, body, customer_name, status, created_at, (photo IS NOT NULL) AS has_photo FROM reviews ORDER BY (status='pending') DESC, created_at DESC LIMIT $1",
    [limit]
  );
  return rows.map(fromRow);
}

export async function moderateReview(
  id: string, status: "approved" | "rejected"
): Promise<boolean> {
  if (!hasDb()) {
    const r = memory().find((x) => x.id === id);
    if (!r) return false;
    r.status = status;
    if (status === "rejected") {
      memoryPhotos().delete(id);
      r.hasPhoto = false;
    }
    return true;
  }
  await ensureCoreTables();
  const r = await pgPool().query(
    `UPDATE reviews SET status=$2, moderated_at=now(),
       photo = CASE WHEN $2='rejected' THEN NULL ELSE photo END
     WHERE id=$1 RETURNING id`,
    [id, status]
  );
  return (r.rowCount ?? 0) > 0;
}

export async function pendingReviewCount(): Promise<number> {
  if (!hasDb()) return memory().filter((r) => r.status === "pending").length;
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT count(*)::int AS n FROM reviews WHERE status='pending'"
    );
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

/**
 * The stored photo copy for one review. Public callers only ever get it
 * for an approved review; the admin preview passes admin=true so the
 * owner can see a pending photo before deciding.
 */
export async function reviewPhoto(
  id: string,
  opts: { admin: boolean }
): Promise<Buffer | null> {
  if (!hasDb()) {
    const r = memory().find((x) => x.id === id);
    if (!r || (!opts.admin && r.status !== "approved")) return null;
    return memoryPhotos().get(id) ?? null;
  }
  await ensureCoreTables();
  const { rows } = await pgPool().query(
    opts.admin
      ? "SELECT photo FROM reviews WHERE id=$1"
      : "SELECT photo FROM reviews WHERE id=$1 AND status='approved'",
    [id]
  );
  const photo = rows[0]?.photo;
  return Buffer.isBuffer(photo) ? photo : null;
}
