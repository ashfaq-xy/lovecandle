import "server-only";
import { Pool } from "pg";

// Single shared Neon/Postgres pool. TLS certificates are verified
// (rejectUnauthorized: true); Neon serves a publicly trusted certificate.
let pool: Pool | null = null;
export function pgPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL || "";
    const local = /localhost|127\.0\.0\.1/.test(url);
    pool = new Pool({
      connectionString: url,
      ssl: local ? undefined : { rejectUnauthorized: true },
      max: 5,
    });
  }
  return pool;
}

export const hasDb = () => Boolean(process.env.DATABASE_URL);
export const useMemoryDb = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";

let coreReady: Promise<void> | null = null;
/** Tables/columns added by the Aug-2026-style fix round; created lazily so
 *  no manual migration step is needed on the live database. */
export function ensureCoreTables(): Promise<void> {
  if (!coreReady) {
    coreReady = (async () => {
      const q = pgPool();
      await q.query(`
        CREATE TABLE IF NOT EXISTS store_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          razorpay_order_id TEXT UNIQUE,
          payment_id TEXT UNIQUE,
          status TEXT NOT NULL DEFAULT 'created'
            CHECK (status IN ('created','paid','failed')),
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL,
          customer_address TEXT NOT NULL,
          customer_pincode TEXT NOT NULL,
          items JSONB NOT NULL,
          subtotal NUMERIC NOT NULL,
          discount NUMERIC NOT NULL DEFAULT 0,
          delivery NUMERIC NOT NULL DEFAULT 0,
          total NUMERIC NOT NULL,
          amount_paise INTEGER NOT NULL,
          coupon TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          paid_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
          email TEXT PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS rate_limit_events (
          id BIGSERIAL PRIMARY KEY,
          bucket TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_rate_bucket_time ON rate_limit_events (bucket, created_at DESC);
        CREATE TABLE IF NOT EXISTS payments (
          payment_id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
      // Audit-fix columns: whether delivery was configured at order time
      // (so free delivery is not later misreported as "to be confirmed"),
      // the optional gift note, and the owner-notification claim stamp.
      await q.query(`
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_configured BOOLEAN;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS gift_note TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS notified_at TIMESTAMPTZ;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'online';
        -- Round-2 (25 Dec 2026), additive only: per-purpose consent saved
        -- with the order / newsletter signup, and complaint tickets.
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ;
        ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN;
        ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ;
        CREATE TABLE IF NOT EXISTS complaints (
          ticket TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT,
          message TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
      // Coupon reservation columns (double-spend protection). Guarded so a
      // database without the loyalty tables yet does not break payments.
      await q.query(`
        DO $$ BEGIN
          IF to_regclass('public.coupons') IS NOT NULL THEN
            ALTER TABLE coupons ADD COLUMN IF NOT EXISTS reserved_order_id TEXT;
            ALTER TABLE coupons ADD COLUMN IF NOT EXISTS reserved_until TIMESTAMPTZ;
          END IF;
        END $$;
      `);
    })().catch((e) => { coreReady = null; throw e; });
  }
  return coreReady;
}
