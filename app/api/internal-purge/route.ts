import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { pgPool, hasDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// One-time purge (23 Dec 2026): delete all loyalty cards and coupons so
// fresh ones can be shared. This route is removed right after use.
const TOKEN_HASH = "41202a7579a0f2532e2e8d7da3b3403cfd28dc60a92cc42f39fcb0876ed24201";

export async function POST(req: NextRequest) {
  const given = req.headers.get("x-purge-token") || "";
  const hash = createHash("sha256").update(given).digest("hex");
  const ok =
    hash.length === TOKEN_HASH.length &&
    timingSafeEqual(Buffer.from(hash), Buffer.from(TOKEN_HASH));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!hasDb()) return NextResponse.json({ error: "no db" }, { status: 503 });
  const q = pgPool();
  const before = await q.query(
    "SELECT (SELECT count(*) FROM coupons) AS coupons, (SELECT count(*) FROM qr_codes) AS cards"
  );
  const delCoupons = await q.query("DELETE FROM coupons");
  const delCards = await q.query("DELETE FROM qr_codes");
  const after = await q.query(
    "SELECT (SELECT count(*) FROM coupons) AS coupons, (SELECT count(*) FROM qr_codes) AS cards"
  );
  return NextResponse.json({
    before: before.rows[0],
    deletedCoupons: delCoupons.rowCount,
    deletedCards: delCards.rowCount,
    after: after.rows[0],
  });
}
