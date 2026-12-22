import "server-only";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { pgPool } from "@/lib/db";
import { signCaptcha } from "./crypto";

// Admin login guard — verify first, pace only failures.
//
//  - Credentials are ALWAYS verified. Backoff state never rejects an
//    attempt before the password/CAPTCHA/2FA check, so the real admin
//    with the correct credentials signs in even while someone else is
//    flooding wrong passwords from another browser/IP. (The earlier
//    design rejected attempts up front once failures piled up, which
//    locked the owner out — that was the bug this replaces.)
//  - Friction applies to WRONG attempts only: the failure response is
//    held for an escalating delay (capped ~15s), a CAPTCHA is forced
//    after 3 failures from anywhere (IP rotation does not avoid it),
//    and per-IP flood caps answer 429. Guessing therefore stays slow
//    while a correct sign-in is never told to wait and retry.
//  - Attempts are still serialized through one in-flight slot (claimed
//    atomically in Neon) so parallel bursts cannot guess in bulk; an
//    attempt that finds the slot busy WAITS for it inside the same
//    request instead of being rejected, and proceeds anyway after a
//    bounded wait so it can never be starved out.
//  - CAPTCHA is a self-hosted math question (no API key, no cost).
//  - Database failures fail open, so a Neon outage never locks the
//    real admin out.

export const CAPTCHA_AFTER_FAILURES = 3;
const MAX_BACKOFF_SECONDS = 15 * 60;
const DECAY_MS = 60 * 60 * 1000;
const SLOT_SECONDS = 25; // one in-flight attempt globally; busy slot = wait, never reject
const SLOT_WAIT_MS = 30_000; // max time an attempt queues for the slot before proceeding anyway
const MAX_GLOBAL_GAP_SECONDS = 15; // pacing cap once global failures pile up

/** Gap enforced between attempts once global failures reach the
 *  CAPTCHA threshold, regardless of source IP. */
export function globalGapSeconds(globalFails: number): number {
  if (globalFails < CAPTCHA_AFTER_FAILURES) return 0;
  return Math.min(2 ** (globalFails - CAPTCHA_AFTER_FAILURES + 1), MAX_GLOBAL_GAP_SECONDS);
}

export function backoffSeconds(fails: number): number {
  if (fails <= 0) return 0;
  return Math.min(2 ** fails, MAX_BACKOFF_SECONDS);
}

export interface GuardState {
  fails: number;
  globalFails: number;
  /** Suggested wait before another attempt, for display only. A correct
   *  sign-in is never blocked by this. */
  retryAfter: number;
  captchaRequired: boolean;
}

/** How long a WRONG attempt's response is held. Escalates with the
 *  failure counts (per-IP and global, so IP rotation does not help),
 *  capped so a held request stays bounded. Correct sign-ins are
 *  never delayed by this. */
export function failureDelaySeconds(state: GuardState): number {
  const worst = Math.max(state.fails, state.globalFails);
  if (worst < CAPTCHA_AFTER_FAILURES) return 1;
  return globalGapSeconds(worst);
}

export async function paceFailure(state: GuardState): Promise<void> {
  await new Promise((r) => setTimeout(r, failureDelaySeconds(state) * 1000));
}

const stateFrom = (
  ipFails: number,
  ipLastFailAt: number | null,
  globalFails: number,
  globalLastFailAt: number | null = null
): GuardState => {
  const decayedIp = ipLastFailAt && Date.now() - ipLastFailAt > DECAY_MS ? 0 : ipFails;
  const wait = backoffSeconds(decayedIp);
  const ipRetry = ipLastFailAt && wait > 0
    ? Math.max(0, Math.ceil((ipLastFailAt + wait * 1000 - Date.now()) / 1000))
    : 0;
  const gap = globalGapSeconds(globalFails);
  const globalRetry = globalLastFailAt && gap > 0
    ? Math.max(0, Math.ceil((globalLastFailAt + gap * 1000 - Date.now()) / 1000))
    : 0;
  // Display hint only (never blocks a correct sign-in); capped at the
  // failure-pacing maximum so it never promises a longer wait than a
  // wrong attempt actually gets.
  const retryAfter = Math.min(Math.max(ipRetry, globalRetry), MAX_GLOBAL_GAP_SECONDS);
  return {
    fails: decayedIp,
    globalFails,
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
         ALTER TABLE admin_login_guard ADD COLUMN IF NOT EXISTS slot_until TIMESTAMPTZ;
         CREATE TABLE IF NOT EXISTS admin_captcha_used (
           nonce TEXT PRIMARY KEY,
           used_at TIMESTAMPTZ NOT NULL DEFAULT now()
         );`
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
    return stateFrom(r.fails, r.lastFailAt, globalFails, globalFails > 0 ? gl.lastFailAt : null);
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
      globalFails,
      globalFails > 0 ? glLast : null
    );
  } catch (e) {
    console.error("[admin] login guard check failed, falling back to token bucket", e);
    return stateFrom(0, null, 0);
  }
}

export interface AttemptClaim {
  state: GuardState;
  /** False only if the bounded slot wait elapsed and the attempt
   *  proceeded without the slot (never rejected). */
  claimed: boolean;
}

/** Claim the single in-flight attempt slot, WAITING for it if another
 *  attempt is running. Backoff state is reported but never blocks the
 *  attempt: credentials are verified regardless, and only wrong
 *  attempts are paced (see paceFailure). */
export async function beginLoginAttempt(ip: string): Promise<AttemptClaim> {
  const deadline = Date.now() + SLOT_WAIT_MS;
  for (;;) {
    const claim = await tryClaimSlot(ip);
    if (claim) return { state: claim, claimed: true };
    if (Date.now() >= deadline) return { state: await getGuardState(ip), claimed: false };
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** One atomic slot-claim try. Returns the guard state on success,
 *  null when another attempt holds the slot. */
async function tryClaimSlot(ip: string): Promise<GuardState | null> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) return stateFrom(0, null, 0);
    const r = memRow(ipKey(ip));
    const gl = memRow(GLOBAL);
    if (Math.max(r.slotUntil, gl.slotUntil) > Date.now()) return null;
    r.slotUntil = Date.now() + SLOT_SECONDS * 1000;
    gl.slotUntil = r.slotUntil;
    return getGuardState(ip);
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
      const slotUntil = Math.max(
        ipRow.slot_until ? new Date(ipRow.slot_until).getTime() : 0,
        glRow.slot_until ? new Date(glRow.slot_until).getTime() : 0
      );
      if (slotUntil > Date.now()) { await client.query("COMMIT"); return null; }
      await client.query(
        "UPDATE admin_login_guard SET slot_until = now() + ($3 || ' seconds')::interval WHERE account IN ($1,$2)",
        [GLOBAL, ipKey(ip), String(SLOT_SECONDS)]
      );
      await client.query("COMMIT");
      const glLast = glRow.last_fail_at ? new Date(glRow.last_fail_at).getTime() : null;
      const globalFails = glLast && Date.now() - glLast > DECAY_MS ? 0 : Number(glRow.fail_count ?? 0);
      return stateFrom(
        Number(ipRow.fail_count ?? 0),
        ipRow.last_fail_at ? new Date(ipRow.last_fail_at).getTime() : null,
        globalFails,
        globalFails > 0 ? glLast : null
      );
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally { client.release(); }
  } catch (e) {
    console.error("[admin] login gate failed, proceeding without slot", e);
    return stateFrom(0, null, 0);
  }
}

async function finish(ip: string, outcome: "failure" | "success" | "neutral"): Promise<GuardState> {
  if (!process.env.DATABASE_URL) {
    if (useMemory()) {
      const r = memRow(ipKey(ip)); const gl = memRow(GLOBAL);
      r.slotUntil = 0; gl.slotUntil = 0;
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
           slot_until = NULL`,
        [GLOBAL, ipKey(ip)]
      );
    } else if (outcome === "success") {
      await pgPool().query("DELETE FROM admin_login_guard WHERE account IN ($1,$2)", [GLOBAL, ipKey(ip)]);
    } else {
      await pgPool().query("UPDATE admin_login_guard SET slot_until=NULL WHERE account IN ($1,$2)", [GLOBAL, ipKey(ip)]);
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

// --- Self-hosted math CAPTCHA (signed, single-use, no API key) --------------
// Token is exp.nonce.sig and lives 2 minutes. The nonce is consumed on
// first verification attempt (right or wrong answer), so a solved token
// cannot be replayed for repeated guessing. The client fetches a fresh
// question after every failure, so legitimate sign-in is unaffected.
const CAPTCHA_TTL_MS = 2 * 60 * 1000;
const usedNonces = new Map<string, number>(); // nonce -> expiry (per instance)

function pruneNonces() {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces) if (exp < now) usedNonces.delete(nonce);
}

/** Consume a nonce exactly once. Returns false if it was already used. */
async function consumeNonce(nonce: string, exp: number): Promise<boolean> {
  pruneNonces();
  if (usedNonces.has(nonce)) return false;
  usedNonces.set(nonce, exp);
  if (!process.env.DATABASE_URL) return true;
  try {
    await ensureTable();
    const { rowCount } = await pgPool().query(
      "INSERT INTO admin_captcha_used (nonce) VALUES ($1) ON CONFLICT (nonce) DO NOTHING",
      [nonce]
    );
    if (Math.random() < 0.01) {
      pgPool().query("DELETE FROM admin_captcha_used WHERE used_at < now() - interval '1 day'").catch(() => {});
    }
    return rowCount === 1;
  } catch (e) {
    // DB outage: the per-instance memory set above still enforces
    // single-use on this instance; never lock the admin out over it.
    console.error("[admin] captcha nonce store failed, using memory only", e);
    return true;
  }
}

export function makeCaptcha(): { question: string; token: string } {
  const a = randomInt(2, 10);
  const b = randomInt(2, 10);
  const subtract = randomInt(0, 2) === 1;
  const [x, y] = subtract && b > a ? [b, a] : [a, b];
  const answer = subtract ? x - y : x + y;
  const exp = Date.now() + CAPTCHA_TTL_MS;
  const nonce = randomBytes(16).toString("hex");
  const payload = `${exp}.${nonce}.${signCaptcha(`captcha:${exp}:${nonce}:${answer}`)}`;
  return { question: subtract ? `${x} - ${y}` : `${x} + ${y}`, token: payload };
}

export async function verifyCaptcha(token: unknown, answer: unknown): Promise<boolean> {
  if (typeof token !== "string" || (typeof answer !== "string" && typeof answer !== "number")) return false;
  const [exp, nonce, sig] = token.split(".");
  if (!exp || !nonce || !sig || !/^[0-9a-f]{32}$/.test(nonce)) return false;
  const expMs = Number(exp);
  if (!Number.isFinite(expMs) || expMs < Date.now() || expMs > Date.now() + CAPTCHA_TTL_MS + 60_000) return false;
  const value = String(answer).trim();
  if (!/^-?\d+$/.test(value)) return false;
  if (!(await consumeNonce(nonce, expMs))) return false;
  const expected = signCaptcha(`captcha:${exp}:${nonce}:${Number(value)}`);
  const ba = Buffer.from(sig), bb = Buffer.from(expected);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
