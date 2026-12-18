import { makeAdminToken, safeEqual } from "@/lib/loyalty/crypto";
import { ADMIN_COOKIE } from "@/lib/loyalty/admin-auth";
import { bad, clientIp, json, rateLimited, recordFail, recordHit } from "@/lib/loyalty/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = `admin-login:${clientIp(req)}`;
  if (rateLimited(key, 20, 5)) return bad("Too many attempts. Please try again after 15 minutes.", 429);
  recordHit(key);
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return bad("ADMIN_PASSWORD is not set (server configuration).", 500);
  let body: { password?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (typeof body.password !== "string" || !safeEqual(body.password, expected)) {
    recordFail(key);
    return bad("Incorrect password.", 401);
  }
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, makeAdminToken(), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
  });
  return res;
}

export async function DELETE() {
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
