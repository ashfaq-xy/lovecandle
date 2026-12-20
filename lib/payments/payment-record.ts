import "server-only";
import { Pool } from "pg";

// Records each verified Razorpay payment once, so a replayed verify request
// cannot confirm the same payment twice (or redeem its coupon twice).
// Fails open: if the database is unavailable, verification proceeds exactly
// as before — a database problem must never tell a paying customer their
// payment failed.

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
        `CREATE TABLE IF NOT EXISTS payments (
           payment_id TEXT PRIMARY KEY,
           order_id TEXT NOT NULL,
           amount_paise INTEGER NOT NULL,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only (mirrors the other stores).
const g = globalThis as unknown as { __lcPayments?: Set<string> };
function memorySet(): Set<string> {
  if (!g.__lcPayments) g.__lcPayments = new Set();
  return g.__lcPayments;
}
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";

/** "recorded" first time, "duplicate" if this payment was already verified,
 *  "unavailable" if the record could not be written (caller proceeds). */
export async function recordVerifiedPayment(
  paymentId: string,
  orderId: string,
  amountPaise: number
): Promise<"recorded" | "duplicate" | "unavailable"> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return "unavailable";
    if (memorySet().has(paymentId)) return "duplicate";
    memorySet().add(paymentId);
    return "recorded";
  }
  try {
    await ensureTable();
    const r = await pgPool().query(
      "INSERT INTO payments (payment_id, order_id, amount_paise) VALUES ($1,$2,$3) ON CONFLICT (payment_id) DO NOTHING",
      [paymentId, orderId, amountPaise]
    );
    return (r.rowCount ?? 0) > 0 ? "recorded" : "duplicate";
  } catch (e) {
    console.error("[payments] could not record verified payment", e);
    return "unavailable";
  }
}
