import "server-only";
import { Pool } from "pg";

// Database-backed admin login lockout. The in-memory limiter in http.ts only
// counts attempts on one server instance, so it can be weakened by spreading
// guesses across instances. This persists failed logins per IP in Neon:
// 5 failures within 15 minutes blocks that IP until the failures age out of
// the window (at most 15 minutes). A successful login clears the failures.
// Every operation fails open: if the database is unavailable, login falls
// back to the in-memory limiter only — the real admin is never locked out
// permanently by a database problem.

const MAX_FAILURES = 5;
const WINDOW_MINUTES = 15;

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
        `CREATE TABLE IF NOT EXISTS admin_login_attempts (
           id BIGSERIAL PRIMARY KEY,
           ip TEXT NOT NULL,
           success BOOLEAN NOT NULL DEFAULT false,
           created_at TIMESTAMPTZ NOT NULL DEFAULT now()
         );
         CREATE INDEX IF NOT EXISTS idx_admin_login_ip_time ON admin_login_attempts (ip, created_at DESC)`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only (mirrors the other stores).
const g = globalThis as unknown as { __lcLoginFails?: Map<string, number[]> };
function memoryFails(): Map<string, number[]> {
  if (!g.__lcLoginFails) g.__lcLoginFails = new Map();
  return g.__lcLoginFails;
}
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";
const windowMs = WINDOW_MINUTES * 60 * 1000;

export async function isLoginLockedOut(ip: string): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return false;
    const now = Date.now();
    const fails = (memoryFails().get(ip) ?? []).filter((t) => now - t < windowMs);
    memoryFails().set(ip, fails);
    return fails.length >= MAX_FAILURES;
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query(
      `SELECT count(*) AS n FROM admin_login_attempts
       WHERE ip=$1 AND success=false AND created_at > now() - ($2 || ' minutes')::interval`,
      [ip, String(WINDOW_MINUTES)]
    );
    return Number(rows[0]?.n ?? 0) >= MAX_FAILURES;
  } catch (e) {
    console.error("[admin] lockout check failed, falling back to in-memory limiter", e);
    return false;
  }
}

export async function recordLoginFailure(ip: string): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) memoryFails().set(ip, [...(memoryFails().get(ip) ?? []), Date.now()]);
    return;
  }
  try {
    await ensureTable();
    await pgPool().query("INSERT INTO admin_login_attempts (ip, success) VALUES ($1,false)", [ip]);
    // Opportunistic cleanup so the table stays small.
    await pgPool().query("DELETE FROM admin_login_attempts WHERE created_at < now() - interval '1 day'");
  } catch (e) {
    console.error("[admin] could not record login failure", e);
  }
}

export async function recordLoginSuccess(ip: string): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) memoryFails().delete(ip);
    return;
  }
  try {
    await ensureTable();
    await pgPool().query("DELETE FROM admin_login_attempts WHERE ip=$1 AND success=false", [ip]);
  } catch (e) {
    console.error("[admin] could not clear login failures", e);
  }
}
