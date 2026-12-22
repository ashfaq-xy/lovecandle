import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { pgPool } from "@/lib/db";
import { signCaptcha } from "./crypto";

// Admin login guard — atomic attempt gate, account+IP design.
//
//  - Each login attempt must first CLAIM a slot in Neon inside one
//    transaction (row locks on the account row and the account+IP row),
//    so parallel bursts cannot slip past the backoff/CAPTCHA check.
//  - Backoff (exponential, capped 15 min, never a permanent lock) is
//    keyed by account+IP: an attacker flooding wrong passwords slows
//    down their own IP, not the real admin on a different connection.
//  - A global account counter still forces a CAPTCHA after 3 failures
//    from anywhere, so rotating IPs does not avoid the CAPTCHA.
//  - CAPTCHA is a self-hosted math question (no API key, no cost).
//  - Database failures fail open to the per-IP token bucket only, so a
//    Neon outage never locks the real admin out.

export const CAPTCHA_AFTER_FAILURES = 3;
const MAX_BACKOFF_SECONDS = 15 * 60;
const DECAY_MS = 60 * 60 * 1000;
const SLOT_SECONDS = 20; // one in-flight attempt per account+IP

export function backoffSeconds(fails: number): number {
  if (fails <= 0) return 0;
  return Math.min(2 ** fails, MAX_BACKOFF_SECONDS);
}

export interface GuardState {
  fails: number;
  retryAfter: number;
  captchaRequired: boolean;
}

const stateFrom = (ipFails: number, ipLastFailAt: number | null, globalFails: number): GuardState => {
  const decayedIp = ipLastFailAt && Date.now() - ipLastFailAt > DECAY_MS ? 0 : ipFails;
  const wait = backoffSeconds(decayedIp);
  const retryAfter = ipLastFailAt && wait > 0
    ? Math.max(0, Math.ceil((ipLastFailAt + wait * 1000 - Date.now()) / 1000))
    : 0;
  return {
    fails: decayedIp,
    retryAfter,
    captchaRequired: decayedIp >= CAPTCHA_AFTER_FAILURES || globalFails >= CAPTCHA_AFTER_FAILURES,
  };
};

let tableReady: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pgPool()
      .query(
        `CREATE TABLE IF NOT EXISTS admin_login_guard (
           account TEXT PRIMARY KEY,
           fail_count INT NOT NULL DEFAULT 0,
           last_fail_at TIMESTAMPTZ
         );
         ALTER TABLE admin_login_guard ADD COLUMN IF NOT EXISTS slot_until TIMESTAMPTZ;`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only.
type MemRow = { fails: number; lastFailAt: number | null; slotUntil: number };
const g = globalThis as unknown as { __lcGuard?: Map<string, MemRow> };
const mem = () => (g.__lcGuard ??= new Map());
const memRow = (k: string): MemRow => {
  const m = mem();
  if (!m.has(k)) m.set(k, { fails: 0, lastFailAt: null, slotUntil: 0 });
  return m.get(k)!;
};
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";
const ipKey = (ip: string) => `admin:${ip}`;
const GLOBAL = "admin";

export async function getGuardState(ip = "unknown"): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return stateFrom(0, null, 0);
    const r = memRow(ipKey(ip));
    const gl = memRow(GLOBAL);
    const globalFails = gl.lastFailAt && Date.now() - gl.lastFailAt > DECAY_MS ? 0 : gl.fails;
    return stateFrom(r.fails, r.lastFailAt, globalFails);
  }
  try {
    await ensureTable();
    const { rows } = await pgPool().query(
      "SELECT account, fail_count, last_fail_at FROM admin_login_guard WHERE account IN ($1,$2)",
      [GLOBAL, ipKey(ip)]
    );
    const byKey = new Map(rows.map((r: { account: string; fail_count: number; last_fail_at: string | null }) => [r.account, r]));
    const ipRow = byKey.get(ipKey(ip));
    const glRow = byKey.get(GLOBAL);
    const glLast = glRow?.last_fail_at ? new Date(glRow.last_fail_at).getTime() : null;
    const globalFails = glLast && Date.now() - glLast > DECAY_MS ? 0 : Number(glRow?.fail_count ?? 0);
    return stateFrom(
      Number(ipRow?.fail_count ?? 0),
      ipRow?.last_fail_at ? new Date(ipRow.last_fail_at).getTime() : null,
      globalFails
    );
  } catch (e) {
    console.error("[admin] login guard check failed, falling back to token bucket", e);
    return stateFrom(0, null, 0);
  }
}

/** Atomically claim the single in-flight attempt slot for account+IP.
 *  Returns the state; retryAfter > 0 means the attempt must wait. */
export async function beginLoginAttempt(ip: string): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return stateFrom(0, null, 0);
    const r = memRow(ipKey(ip));
    const state = await getGuardState(ip);
    if (state.retryAfter > 0) return state;
    if (r.slotUntil > Date.now()) return { ...state, retryAfter: Math.ceil((r.slotUntil - Date.now()) / 1000) };
    r.slotUntil = Date.now() + SLOT_SECONDS * 1000;
    return state;
  }
  try {
    await ensureTable();
    const client = await pgPool().connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO admin_login_guard (account) VALUES ($1),($2) ON CONFLICT (account) DO NOTHING`,
        [GLOBAL, ipKey(ip)]
      );
      const { rows } = await client.query(
        "SELECT account, fail_count, last_fail_at, slot_until FROM admin_login_guard WHERE account IN ($1,$2) ORDER BY account FOR UPDATE",
        [GLOBAL, ipKey(ip)]
      );
      const byKey = new Map(rows.map((r: { account: string; fail_count: number; last_fail_at: string | null; slot_until: string | null }) => [r.account, r]));
      const ipRow = byKey.get(ipKey(ip))!;
      const glRow = byKey.get(GLOBAL)!;
      const glLast = glRow.last_fail_at ? new Date(glRow.last_fail_at).getTime() : null;
      const globalFails = glLast && Date.now() - glLast > DECAY_MS ? 0 : Number(glRow.fail_count ?? 0);
      const state = stateFrom(
        Number(ipRow.fail_count ?? 0),
        ipRow.last_fail_at ? new Date(ipRow.last_fail_at).getTime() : null,
        globalFails
      );
      if (state.retryAfter > 0) { await client.query("COMMIT"); return state; }
      const slotUntil = ipRow.slot_until ? new Date(ipRow.slot_until).getTime() : 0;
      if (slotUntil > Date.now()) {
        await client.query("COMMIT");
        return { ...state, retryAfter: Math.max(1, Math.ceil((slotUntil - Date.now()) / 1000)) };
      }
      await client.query(
        "UPDATE admin_login_guard SET slot_until = now() + ($2 || ' seconds')::interval WHERE account=$1",
        [ipKey(ip), String(SLOT_SECONDS)]
      );
      await client.query("COMMIT");
      return state;
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally { client.release(); }
  } catch (e) {
    console.error("[admin] login gate failed, falling back to token bucket", e);
    return stateFrom(0, null, 0);
  }
}

async function finish(ip: string, outcome: "failure" | "success" | "neutral"): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) {
      const r = memRow(ipKey(ip)); const gl = memRow(GLOBAL);
      r.slotUntil = 0;
      if (outcome === "failure") {
        if (r.lastFailAt && Date.now() - r.lastFailAt > DECAY_MS) r.fails = 0;
        if (gl.lastFailAt && Date.now() - gl.lastFailAt > DECAY_MS) gl.fails = 0;
        r.fails += 1; r.lastFailAt = Date.now();
        gl.fails += 1; gl.lastFailAt = Date.now();
      } else if (outcome === "success") {
        r.fails = 0; r.lastFailAt = null; gl.fails = 0; gl.lastFailAt = null;
      }
    }
    return getGuardState(ip);
  }
  try {
    await ensureTable();
    if (outcome === "failure") {
      await pgPool().query(
        `INSERT INTO admin_login_guard (account, fail_count, last_fail_at) VALUES ($1,1,now()),($2,1,now())
         ON CONFLICT (account) DO UPDATE SET
           fail_count = CASE WHEN admin_login_guard.last_fail_at < now() - interval '1 hour'
                             THEN 1 ELSE admin_login_guard.fail_count + 1 END,
           last_fail_at = now(),
           slot_until = CASE WHEN admin_login_guard.account=$2 THEN NULL ELSE admin_login_guard.slot_until END`,
        [GLOBAL, ipKey(ip)]
      );
    } else if (outcome === "success") {
      await pgPool().query("DELETE FROM admin_login_guard WHERE account IN ($1,$2)", [GLOBAL, ipKey(ip)]);
    } else {
      await pgPool().query("UPDATE admin_login_guard SET slot_until=NULL WHERE account=$1", [ipKey(ip)]);
    }
  } catch (e) {
    console.error("[admin] could not finish login attempt", e);
  }
  return getGuardState(ip);
}

export const recordGuardFailure = (ip: string) => finish(ip, "failure");
export const recordGuardSuccess = (ip: string) => finish(ip, "success");
export const releaseLoginAttempt = (ip: string) => finish(ip, "neutral");

// --- Per-IP token bucket (flood cap, in-memory per instance) ----------------
const BUCKET_CAPACITY = 10;
const REFILL_PER_SECOND = 1 / 30;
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
export function makeCaptcha(): { question: string; token: string } {
  const a = randomInt(2, 10);
  const b = randomInt(2, 10);
  const subtract = randomInt(0, 2) === 1;
  const [x, y] = subtract && b > a ? [b, a] : [a, b];
  const answer = subtract ? x - y : x + y;
  const exp = Date.now() + 5 * 60 * 1000;
  const payload = `${exp}.${signCaptcha(`captcha:${exp}:${answer}`)}`;
  return { question: subtract ? `${x} - ${y}` : `${x} + ${y}`, token: payload };
}

export function verifyCaptcha(token: unknown, answer: unknown): boolean {
  if (typeof token !== "string" || (typeof answer !== "string" && typeof answer !== "number")) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const value = String(answer).trim();
  if (!/^-?\d+$/.test(value)) return false;
  const expected = signCaptcha(`captcha:${exp}:${Number(value)}`);
  const ba = Buffer.from(sig), bb = Buffer.from(expected);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
