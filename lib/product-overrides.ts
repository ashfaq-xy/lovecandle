import "server-only";
import { pgPool, useMemoryDb } from "@/lib/db";
import { logError } from "@/lib/log";

// Price/stock overrides set from the website admin. The catalogue itself
// (names, descriptions, photos) stays in data/products.json; only price,
// original price and stock can be overridden here, so the shop never breaks
// if the database is unavailable — reads fall back to the JSON values.

export interface ProductOverride {
  price: number | null;
  originalPrice: number | null;
  stock: string | null;
  // Fragrance facts filled by the owner in admin; shown on the product
  // page only when filled. Never invented in code.
  fragranceNotes: string | null;
  scentStrength: string | null;
  roomSize: string | null;
  stockQty: number | null; // tracked inventory count; null = not tracked
}


export function ensureOverridesTable(): Promise<void> { return ensureTable(); }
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
         );
         ALTER TABLE product_overrides ADD COLUMN IF NOT EXISTS fragrance_notes TEXT;
         ALTER TABLE product_overrides ADD COLUMN IF NOT EXISTS scent_strength TEXT;
         ALTER TABLE product_overrides ADD COLUMN IF NOT EXISTS room_size TEXT;
         ALTER TABLE product_overrides ADD COLUMN IF NOT EXISTS stock_qty INTEGER;`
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
const useMemory = useMemoryDb;

export async function getOverrides(): Promise<Map<string, ProductOverride>> {
  const out = new Map<string, ProductOverride>();
  if (!process.env.DATABASE_URL) {
    if (useMemory()) for (const [k, v] of memoryStore()) out.set(k, v);
    return out;
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query(
      "SELECT product_id, price, original_price, stock, fragrance_notes, scent_strength, room_size, stock_qty FROM product_overrides"
    );
    for (const r of rows as Array<{ product_id: string; price: string | null; original_price: string | null; stock: string | null; fragrance_notes: string | null; scent_strength: string | null; room_size: string | null; stock_qty: number | null }>) {
      out.set(r.product_id, {
        price: r.price == null ? null : Number(r.price),
        originalPrice: r.original_price == null ? null : Number(r.original_price),
        stock: r.stock,
        fragranceNotes: r.fragrance_notes,
        scentStrength: r.scent_strength,
        roomSize: r.room_size,
        stockQty: r.stock_qty == null ? null : Number(r.stock_qty),
      });
    }
  } catch (e) {
    logError("[products] override read failed, using catalogue prices", e);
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
    `INSERT INTO product_overrides
       (product_id, price, original_price, stock, fragrance_notes, scent_strength, room_size, stock_qty, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
     ON CONFLICT (product_id) DO UPDATE SET price=$2, original_price=$3, stock=$4,
       fragrance_notes=$5, scent_strength=$6, room_size=$7, stock_qty=$8, updated_at=now()`,
    [id, o.price, o.originalPrice, o.stock, o.fragranceNotes, o.scentStrength, o.roomSize, o.stockQty]
  );
}
