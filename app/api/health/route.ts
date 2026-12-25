import { NextResponse } from "next/server";
import { hasDb, pgPool } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/health — uptime-monitor target. Returns 200 only when the site
// is serving AND the database answers, so a monitor pinging this URL
// catches both a down site and a down database. Reveals nothing beyond
// up/down. The DB result is cached briefly per instance so repeated
// pings cannot hammer the database.
let cached: { at: number; dbOk: boolean } | null = null;
const CACHE_MS = 30_000;

async function dbOk(): Promise<boolean> {
  if (!hasDb()) return false;
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.dbOk;
  let ok = false;
  try {
    await Promise.race([
      pgPool().query("SELECT 1"),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5_000)),
    ]);
    ok = true;
  } catch {
    ok = false;
  }
  cached = { at: Date.now(), dbOk: ok };
  return ok;
}

export async function GET() {
  const db = await dbOk();
  return NextResponse.json(
    { ok: db, db },
    { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
