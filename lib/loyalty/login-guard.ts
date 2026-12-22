import "server-only";
import { Pool } from "pg";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

// Account-based admin login guard (replaces the old IP-only lockout).
//
// Design, following standard brute-force defence practice:
//  - Failed attempts are counted against the ACCOUNT (there is one admin
//    account), not only the IP, so spreading guesses across IPs/instances
//    does not reset the count. The counter lives in Neon (the existing
//    database) instead of a paid Redis service.
//  - The account is never permanently locked. Each failure makes the next
//    attempt wait longer (exponential backoff, capped at 15 minutes), so
//    guessing becomes impractically slow while the real admin can always
//    get in after a short wait.
//  - After 3 failures a CAPTCHA is required. It is a self-hosted math
//    question signed with the server secret — no third-party service,
//    no API key, no cost.
//  - A per-IP token bucket additionally caps request floods with 429.
// Every database operation fails open (like the previous lockout): if Neon
// is unavailable, login falls back to the in-memory token bucket only, so
// the real admin is never locked out by a database problem.

const ACCOUNT = "admin";
export const CAPTCHA_AFTER_FAILURES = 3;
const MAX_BACKOFF_SECONDS = 15 * 60; // cap: never worse than the old 15-min lockout
const DECAY_MS = 60 * 60 * 1000; // failures older than 1 hour stop counting

/** Seconds the next attempt must wait after `fails` consecutive failures. */
export function backoffSeconds(fails: number): number {
  if (fails <= 0) return 0;
  return Math.min(2 ** fails, MAX_BACKOFF_SECONDS); // 2, 4, 8, 16, 32, ... 900
}

export interface GuardState {
  fails: number;
  /** Seconds until the next attempt is allowed (0 = allowed now). */
  retryAfter: number;
  captchaRequired: boolean;
}

const stateFrom = (fails: number, lastFailAt: number | null): GuardState => {
  if (lastFailAt && Date.now() - lastFailAt > DECAY_MS) fails = 0;
  const wait = backoffSeconds(fails);
  const retryAfter =
    lastFailAt && wait > 0
      ? Math.max(0, Math.ceil((lastFailAt + wait * 1000 - Date.now()) / 1000))
      : 0;
  return { fails, retryAfter, captchaRequired: fails >= CAPTCHA_AFTER_FAILURES };
};

// --- Neon-backed counter ----------------------------------------------------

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
        `CREATE TABLE IF NOT EXISTS admin_login_guard (
           account TEXT PRIMARY KEY,
           fail_count INT NOT NULL DEFAULT 0,
           last_fail_at TIMESTAMPTZ
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only (mirrors the other stores).
const g = globalThis as unknown as { __lcLoginGuard?: { fails: number; lastFailAt: number | null } };
const memory = () => (g.__lcLoginGuard ??= { fails: 0, lastFailAt: null });
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";

export async function getGuardState(): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return stateFrom(0, null);
    const m = memory();
    return stateFrom(m.fails, m.lastFailAt);
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query(
      "SELECT fail_count, last_fail_at FROM admin_login_guard WHERE account=$1",
      [ACCOUNT]
    );
    if (!rows.length) return stateFrom(0, null);
    const last = rows[0].last_fail_at ? new Date(rows[0].last_fail_at).getTime() : null;
    return stateFrom(Number(rows[0].fail_count ?? 0), last);
  } catch (e) {
    console.error("[admin] login guard check failed, falling back to token bucket", e);
    return stateFrom(0, null);
  }
}

export async function recordGuardFailure(): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) {
      const m = memory();
      if (m.lastFailAt && Date.now() - m.lastFailAt > DECAY_MS) m.fails = 0;
      m.fails += 1;
      m.lastFailAt = Date.now();
      return stateFrom(m.fails, m.lastFailAt);
    }
    return stateFrom(0, null);
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query(
      `INSERT INTO admin_login_guard (account, fail_count, last_fail_at)
       VALUES ($1, 1, now())
       ON CONFLICT (account) DO UPDATE SET
         fail_count = CASE
           WHEN admin_login_guard.last_fail_at < now() - interval '1 hour' THEN 1
           ELSE admin_login_guard.fail_count + 1 END,
         last_fail_at = now()
       RETURNING fail_count, last_fail_at`,
      [ACCOUNT]
    );
    const last = rows[0]?.last_fail_at ? new Date(rows[0].last_fail_at).getTime() : Date.now();
    return stateFrom(Number(rows[0]?.fail_count ?? 1), last);
  } catch (e) {
    console.error("[admin] could not record login failure", e);
    return stateFrom(0, null);
  }
}

export async function recordGuardSuccess(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) g.__lcLoginGuard = { fails: 0, lastFailAt: null };
    return;
  }
  try {
    await ensureTable();
    await pgPool().query("DELETE FROM admin_login_guard WHERE account=$1", [ACCOUNT]);
  } catch (e) {
    console.error("[admin] could not clear login failures", e);
  }
}

// --- Per-IP token bucket (flood cap, in-memory per instance) ----------------

const BUCKET_CAPACITY = 10; // burst of 10 login requests per IP
const REFILL_PER_SECOND = 1 / 30; // then 1 request every 30 seconds
const buckets = new Map<string, { tokens: number; updatedAt: number }>();

export function takeLoginToken(ip: string): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b) { b = { tokens: BUCKET_CAPACITY, updatedAt: now }; buckets.set(ip, b); }
  b.tokens = Math.min(BUCKET_CAPACITY, b.tokens + ((now - b.updatedAt) / 1000) * REFILL_PER_SECOND);
  b.updatedAt = now;
  if (b.tokens >= 1) { b.tokens -= 1; return { ok: true, retryAfter: 0 }; }
  return { ok: false, retryAfter: Math.ceil((1 - b.tokens) / REFILL_PER_SECOND) };
}

// --- Self-hosted math CAPTCHA (signed, stateless, no API key) ---------------

const secret = () => {
  const s = process.env.CLAIM_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("CLAIM_SECRET is not set");
  return "dev-only-claim-secret-change-me";
};
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("hex");

export function makeCaptcha(): { question: string; token: string } {
  const a = randomInt(2, 10);
  const b = randomInt(2, 10);
  const subtract = randomInt(0, 2) === 1;
  const [x, y] = subtract && b > a ? [b, a] : [a, b];
  const answer = subtract ? x - y : x + y;
  const exp = Date.now() + 5 * 60 * 1000; // valid 5 minutes
  const payload = `${exp}.${sign(`captcha:${exp}:${answer}`)}`;
  return { question: subtract ? `${x} - ${y}` : `${x} + ${y}`, token: payload };
}

export function verifyCaptcha(token: unknown, answer: unknown): boolean {
  if (typeof token !== "string" || typeof answer !== "string" && typeof answer !== "number") return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const value = String(answer).trim();
  if (!/^-?\d+$/.test(value)) return false;
  const expected = sign(`captcha:${exp}:${Number(value)}`);
  const ba = Buffer.from(sig), bb = Buffer.from(expected);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
