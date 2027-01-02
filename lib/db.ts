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
// In-memory mock database for local development and the local E2E suite
// (tests/e2e-local.mjs sets LC_LOCAL_MEMORY_DB=1 against a production
// build). Never set LC_LOCAL_MEMORY_DB in a real deployment: data would
// live in server memory and vanish on restart.
export const useMemoryDb = () =>
  !process.env.DATABASE_URL &&
  (process.env.NODE_ENV !== "production" || process.env.LC_LOCAL_MEMORY_DB === "1");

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
      // Round-3 (25 Dec 2026), additive only: gift wrap fee, invoice
      // number series, shipment tracking, idempotent stock decrement,
      // and moderated customer reviews.
      await q.query(`
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS gift_wrap_fee NUMERIC NOT NULL DEFAULT 0;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS invoice_no TEXT UNIQUE;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS stock_applied BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipment_status TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS awb_code TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url TEXT;
        CREATE SEQUENCE IF NOT EXISTS invoice_serial_seq;
        CREATE TABLE IF NOT EXISTS reviews (
          id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL,
          product_id TEXT NOT NULL,
          rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
          body TEXT NOT NULL,
          customer_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending','approved','rejected')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          moderated_at TIMESTAMPTZ,
          UNIQUE (order_id, product_id)
        );
        CREATE INDEX IF NOT EXISTS idx_reviews_product_status
          ON reviews (product_id, status, created_at DESC);
        -- Review photo (2 Jan 2027), additive only: the stored value is
        -- always our resized, re-encoded JPEG copy, never the upload.
        ALTER TABLE reviews ADD COLUMN IF NOT EXISTS photo BYTEA;
      `);
      // Round-4 (25 Dec 2026), additive only: fulfilment workflow +
      // returns/refund tracking on orders, owner-built bundles, and the
      // notify-me waitlist for out-of-stock candles.
      await q.query(`
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfilment_status TEXT NOT NULL DEFAULT 'new';
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS fulfilment_updated_at TIMESTAMPTZ;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS return_note TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_status TEXT NOT NULL DEFAULT 'none';
        CREATE TABLE IF NOT EXISTS bundles (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          price NUMERIC NOT NULL,
          items JSONB NOT NULL,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS waitlist (
          id BIGSERIAL PRIMARY KEY,
          product_id TEXT NOT NULL,
          phone TEXT NOT NULL,
          consent BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          notified_at TIMESTAMPTZ,
          UNIQUE (product_id, phone)
        );
        CREATE INDEX IF NOT EXISTS idx_waitlist_product ON waitlist (product_id, created_at);
      `);
      // Round-6 (25 Dec 2026), additive only: buyer vs recipient and the
      // structured delivery address. customer_name/phone/address/pincode
      // stay the delivery identity so legacy rows and every existing
      // surface keep working; new columns are nullable for old orders.
      await q.query(`
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_name TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_phone TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_email TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_gift BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_name TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_phone TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS addr_house TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS addr_street TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS addr_landmark TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS addr_city TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS addr_state TEXT;
      `);
      // Reel-8 (26 Dec 2026), additive only: optional thank-you survey
      // answers on the order itself (no separate table to join).
      await q.query(`
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS survey_source TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS survey_for TEXT;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS survey_at TIMESTAMPTZ;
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
