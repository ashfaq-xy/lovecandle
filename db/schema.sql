-- LOVE CANDLE parcel-QR loyalty schema (Postgres: Supabase / Neon)
-- Run once in your database SQL editor.

CREATE TABLE IF NOT EXISTS qr_codes (
  id          BIGSERIAL PRIMARY KEY,
  code_hash   TEXT NOT NULL UNIQUE,               -- SHA-256 of the printed code (plaintext never stored)
  status      TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused','scanned','redeemed','expired')),
  batch_id    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  scanned_at  TIMESTAMPTZ,
  redeemed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS coupons (
  id          BIGSERIAL PRIMARY KEY,
  qr_code_id  BIGINT NOT NULL UNIQUE REFERENCES qr_codes(id),  -- UNIQUE = one coupon per QR, enforced by DB
  code        TEXT NOT NULL UNIQUE,
  value       INTEGER NOT NULL,
  min_order   INTEGER NOT NULL,
  expiry      TIMESTAMPTZ NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','redeemed','expired')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS customers (
  id           BIGSERIAL PRIMARY KEY,
  phone        TEXT NOT NULL,
  consent      BOOLEAN NOT NULL DEFAULT false,
  qr_code_hash TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id          BIGSERIAL PRIMARY KEY,
  action      TEXT NOT NULL,
  coupon_code TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_qr_scanned ON qr_codes (scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (phone);

-- Admin price/stock overrides (created automatically by the app on first use;
-- kept here for reference). The catalogue stays in data/products.json.
CREATE TABLE IF NOT EXISTS product_overrides (
  product_id     TEXT PRIMARY KEY,
  price          NUMERIC NULL,
  original_price NUMERIC NULL,
  stock          TEXT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Admin login lockout (created automatically by the app on first use):
-- 5 failed logins from one IP within 15 minutes blocks that IP until the
-- failures age out of the window.
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  ip         TEXT NOT NULL,
  success    BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_login_ip_time ON admin_login_attempts (ip, created_at DESC);

-- Verified online payments (created automatically by the app on first use):
-- one row per Razorpay payment, so a replayed verify cannot double-confirm.
CREATE TABLE IF NOT EXISTS payments (
  payment_id   TEXT PRIMARY KEY,
  order_id     TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Online orders with customer/delivery details (created automatically).
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  razorpay_order_id TEXT UNIQUE,
  payment_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed')),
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

-- Admin-editable settings (delivery charge etc.), newsletter, rate limits.
CREATE TABLE IF NOT EXISTS store_settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rate_limit_events (
  id BIGSERIAL PRIMARY KEY, bucket TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rate_bucket_time ON rate_limit_events (bucket, created_at DESC);

-- Coupon reservation (double-spend protection).
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS reserved_order_id TEXT;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS reserved_until TIMESTAMPTZ;
