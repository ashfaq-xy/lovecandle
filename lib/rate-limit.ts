import "server-only";
import { createHash } from "node:crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import { logError } from "@/lib/log";

// Database-backed fixed-window rate limiter, shared across server
// instances (the old limiter was per-instance memory). Bucket names are
// hashed so raw IP addresses are not stored. Fails open on database
// errors — a limiter outage must never block paying customers — and
// falls back to memory for local development without a database.

const WINDOW_MINUTES = 15;
const bucketHash = (key: string) => createHash("sha256").update(key).digest("hex").slice(0, 32);

const g = globalThis as unknown as { __lcRate?: Map<string, number[]> };
function memoryHits(key: string): number[] {
  if (!g.__lcRate) g.__lcRate = new Map();
  if (g.__lcRate.size > 5000) g.__lcRate.clear(); // hard bound, dev fallback only
  const now = Date.now();
  const hits = (g.__lcRate.get(key) ?? []).filter((t) => now - t < WINDOW_MINUTES * 60_000);
  g.__lcRate.set(key, hits);
  return hits;
}

/** Records one hit and returns true when the caller should be blocked.
 *  Customer paths fail open on database errors; admin paths pass
 *  failClosed so an outage cannot lift guessing limits. */
export async function dbRateLimited(
  key: string,
  maxHits: number,
  opts: { failClosed?: boolean } = {}
): Promise<boolean> {
  if (!hasDb()) {
    if (!useMemoryDb()) return Boolean(opts.failClosed);
    const hits = memoryHits(key);
    hits.push(Date.now());
    return hits.length > maxHits;
  }
  try {
    await ensureCoreTables();
    const bucket = bucketHash(key);
    const client = await pgPool().connect();
    let rows: Array<{ n: number }>;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [bucket]);
      await client.query("INSERT INTO rate_limit_events (bucket) VALUES ($1)", [bucket]);
      const r = await client.query(
        `SELECT count(*)::int AS n FROM rate_limit_events
         WHERE bucket = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
        [bucket, String(WINDOW_MINUTES)]
      );
      rows = r.rows;
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally { client.release(); }
    // Opportunistic cleanup so the table cannot grow without bound.
    if (Math.random() < 0.01) {
      pgPool().query("DELETE FROM rate_limit_events WHERE created_at < now() - interval '1 day'").catch(() => {});
    }
    return Number(rows[0]?.n ?? 0) > maxHits;
  } catch (e) {
    logError("[rate-limit] check failed", e);
    return Boolean(opts.failClosed);
  }
}
