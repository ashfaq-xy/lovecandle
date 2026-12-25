import { ADMIN_COOKIE, bumpAdminSessionVersion, isAdmin } from "@/lib/loyalty/admin-auth";
import { makeAdminToken } from "@/lib/loyalty/crypto";
import { safeEqual } from "@/lib/loyalty/crypto";
import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { logError } from "@/lib/log";
import {
  beginTwoFactorEnrollment,
  confirmTwoFactorEnrollment,
  disableTwoFactor,
  twoFactorStatus,
} from "@/lib/loyalty/two-factor";

export const dynamic = "force-dynamic";

// Two-factor management. Every action needs a signed-in admin session;
// turning 2FA off additionally re-checks the password. The TOTP secret
// is returned only by "begin", only to the signed-in admin, and only
// while enrollment is pending — never after 2FA is on.

export async function GET() {
  if (!(await isAdmin())) return bad("Not signed in.", 401);
  return json({ ok: true, ...(await twoFactorStatus()) });
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Not signed in.", 401);
  if (await dbRateLimited(`admin-2fa:${clientIp(req)}`, 30)) {
    return bad("Too many attempts. Please wait a few minutes and try again.", 429);
  }
  let body: { action?: unknown; code?: unknown; password?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }

  try {
    if (body.action === "begin") {
      const { secret, qrDataUrl } = await beginTwoFactorEnrollment();
      return json({ ok: true, secret, qrDataUrl });
    }
    if (body.action === "confirm") {
      if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code.trim())) {
        return bad("Please enter the 6-digit code from your authenticator app.");
      }
      const result = await confirmTwoFactorEnrollment(body.code);
      if (!result) {
        return bad("That code did not match. Check the app and try the current code — setup has not been turned on.", 401);
      }
      // 2FA change signs out every other session; this browser gets a
      // fresh cookie at the new version so the owner is not locked out.
      const version = await bumpAdminSessionVersion();
      const res = json({ ok: true, enabled: true, recoveryCodes: result.recoveryCodes });
      res.cookies.set(ADMIN_COOKIE, makeAdminToken(version), {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
      });
      return res;
    }
    if (body.action === "disable") {
      const expected = process.env.ADMIN_PASSWORD;
      if (!expected) return bad("Admin sign-in is not configured.", 500);
      if (typeof body.password !== "string" || !safeEqual(body.password, expected)) {
        return bad("Incorrect password. Two-factor authentication is still on.", 401);
      }
      await disableTwoFactor();
      const version = await bumpAdminSessionVersion();
      const res = json({ ok: true, enabled: false });
      res.cookies.set(ADMIN_COOKIE, makeAdminToken(version), {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
      });
      return res;
    }
    return bad("Unknown action.");
  } catch (e) {
    logError("[admin] two-factor action failed", e);
    return bad(e instanceof Error ? e.message : "Something went wrong. Please try again.", 500);
  }
}
