import "server-only";
import { Pool } from "pg";

// Price/stock overrides set from the website admin. The catalogue itself
// (names, descriptions, photos) stays in data/products.json; only price,
// original price and stock can be overridden here, so the shop never breaks
// if the database is unavailable — reads fall back to the JSON values.

export interface ProductOverride {
  price: number | null;
  originalPrice: number | null;
  stock: string | null;
}

let pool: Pool | null = null;
function pgPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL?.includes("localhost") ? undefined : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return pool;
}

let tableReady: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pgPool()
      .query(
        `CREATE TABLE IF NOT EXISTS product_overrides (
           product_id TEXT PRIMARY KEY,
           price NUMERIC NULL,
           original_price NUMERIC NULL,
           stock TEXT NULL,
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only (mirrors the loyalty store).
const g = globalThis as unknown as { __lcOverrides?: Map<string, ProductOverride> };
function memoryStore(): Map<string, ProductOverride> {
  if (!g.__lcOverrides) g.__lcOverrides = new Map();
  return g.__lcOverrides;
}
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";

export async function getOverrides(): Promise<Map<string, ProductOverride>> {
  const out = new Map<string, ProductOverride>();
  if (!process.env.DATABASE_URL) {
    if (useMemory()) for (const [k, v] of memoryStore()) out.set(k, v);
    return out;
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query("SELECT product_id, price, original_price, stock FROM product_overrides");
    for (const r of rows as Array<{ product_id: string; price: string | null; original_price: string | null; stock: string | null }>) {
      out.set(r.product_id, {
        price: r.price == null ? null : Number(r.price),
        originalPrice: r.original_price == null ? null : Number(r.original_price),
        stock: r.stock,
      });
    }
  } catch (e) {
    console.error("[products] override read failed, using catalogue prices", e);
  }
  return out;
}

export async function setOverride(id: string, o: ProductOverride): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) { memoryStore().set(id, o); return; }
    throw new Error("DATABASE_URL is not set");
  }
  await ensureTable();
  await pgPool().query(
    `INSERT INTO product_overrides (product_id, price, original_price, stock, updated_at)
     VALUES ($1,$2,$3,$4, now())
     ON CONFLICT (product_id) DO UPDATE SET price=$2, original_price=$3, stock=$4, updated_at=now()`,
    [id, o.price, o.originalPrice, o.stock]
  );
}
