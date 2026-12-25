import { cookies } from "next/headers";
import { claimReward } from "@/lib/loyalty/service";
import { hashCode, makeClaimToken } from "@/lib/loyalty/crypto";
import { claimCookieName } from "@/lib/loyalty/admin-auth";
import { bad, clientIp, json, validCodeFormat } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (await dbRateLimited(`claim:${clientIp(req)}`, 30)) return bad("Too many attempts. Please try again in a little while.", 429);
  let body: { code?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (!validCodeFormat(body.code)) return json({ ok: true, view: { kind: "invalid" } });
  const code = body.code.trim().toUpperCase();
  const cookieName = claimCookieName(hashCode(code));
  try {
    const { view, setCookieFor } = await claimReward(code, (await cookies()).get(cookieName)?.value);
    const res = json({ ok: true, view });
    if (setCookieFor) {
      res.cookies.set(cookieName, makeClaimToken(setCookieFor), {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
        path: "/", maxAge: 60 * 60 * 24 * 60,
      });
    }
    return res;
  } catch (e) {
    logError("[loyalty] claim failed", e);
    return bad("Something went wrong. Please try again in a little while.", 500);
  }
}
