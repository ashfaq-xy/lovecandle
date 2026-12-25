import { NextResponse } from "next/server";
import { makeAdminToken, safeEqual } from "@/lib/loyalty/crypto";
import { ADMIN_COOKIE, getAdminSessionVersion } from "@/lib/loyalty/admin-auth";
import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import {
  beginLoginAttempt,
  paceFailure,
  recordGuardFailure,
  recordGuardSuccess,
  releaseLoginAttempt,
  takeLoginToken,
  verifyCaptcha,
  type GuardState,
} from "@/lib/loyalty/login-guard";
import { twoFactorStatus, verifyTwoFactorCode } from "@/lib/loyalty/two-factor";

export const dynamic = "force-dynamic";

const tooMany = (retryAfter: number, captchaRequired: boolean) =>
  NextResponse.json(
    {
      ok: false,
      message: `Too many attempts. Please wait ${retryAfter} second${retryAfter === 1 ? "" : "s"} and try again.`,
      retryAfter,
      captchaRequired,
    },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );

/** A wrong attempt: record it, hold the response (escalating delay, so
 *  guessing stays slow even across rotating IPs), and apply the per-IP
 *  flood caps. Correct credentials never pass through here. */
async function failure(ip: string, message: string, extra: Record<string, unknown> = {}) {
  const next: GuardState = await recordGuardFailure(ip);
  await paceFailure(next);
  if (await dbRateLimited(`admin-login:${ip}`, 30, { failClosed: true })) return tooMany(60, next.captchaRequired);
  const token = takeLoginToken(ip);
  if (!token.ok) return tooMany(token.retryAfter, next.captchaRequired);
  return json(
    { ok: false, message, retryAfter: next.retryAfter, captchaRequired: next.captchaRequired, ...extra },
    401
  );
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return bad("Admin sign-in is not configured.", 500);
  let body: { password?: unknown; captchaToken?: unknown; captchaAnswer?: unknown; twoFactorCode?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }

  // Verify first, pace only failures. The attempt slot serializes
  // sign-ins (waiting inside this request if another attempt is in
  // flight), but backoff state never rejects an attempt before the
  // credentials are checked — so the real admin signs in with the
  // correct password/code even while someone else is flooding wrong
  // passwords from another browser. Only wrong attempts are slowed.
  const { state } = await beginLoginAttempt(ip);

  const passwordOk = typeof body.password === "string" && safeEqual(body.password, expected);

  // After 3 failures a CAPTCHA must also be solved. If the password is
  // right but the CAPTCHA is missing/wrong, that is a prompt, not a
  // failure: no counter bump, no delay, and the 2FA code is not
  // consumed. The message is identical either way, so it does not
  // reveal whether the password was correct.
  if (state.captchaRequired && !(await verifyCaptcha(body.captchaToken, body.captchaAnswer))) {
    if (passwordOk) {
      await releaseLoginAttempt(ip);
      return json(
        {
          ok: false,
          message: "Please solve the verification question correctly and try again.",
          retryAfter: 0,
          captchaRequired: true,
        },
        401
      );
    }
    return failure(ip, "Please solve the verification question correctly and try again.", {
      captchaRequired: true,
    });
  }

  if (!passwordOk) return failure(ip, "Incorrect password.");

  // Two-factor code, only once the admin has enrolled and confirmed
  // it. Until then sign-in stays password-only, so a half-finished
  // setup can never lock the admin out. A missing code is a prompt,
  // not a failure; a wrong code counts as a failure and gets the
  // same pacing/CAPTCHA treatment as a wrong password.
  const twoFactor = await twoFactorStatus();
  if (twoFactor.unavailable) {
    // Fail closed: 2FA state could not be read, so sign-in is refused
    // rather than downgraded to password-only. Temporary — it clears
    // as soon as the database answers again.
    await releaseLoginAttempt(ip);
    return json(
      {
        ok: false,
        message: "Sign-in is temporarily unavailable. Please try again in a few minutes.",
        retryAfter: 60,
        captchaRequired: state.captchaRequired,
      },
      503
    );
  }
  if (twoFactor.enabled) {
    const code = typeof body.twoFactorCode === "string" ? body.twoFactorCode.trim() : "";
    if (!code) {
      await releaseLoginAttempt(ip);
      return json(
        {
          ok: false,
          twoFactorRequired: true,
          message: "Enter the 6-digit code from your authenticator app (or a recovery code).",
          captchaRequired: state.captchaRequired,
        },
        401
      );
    }
    const verdict = await verifyTwoFactorCode(code);
    if (verdict === "unavailable") {
      await releaseLoginAttempt(ip);
      return json(
        {
          ok: false,
          twoFactorRequired: true,
          message: "Sign-in is temporarily unavailable. Please try again in a few minutes, or use a recovery code.",
          retryAfter: 60,
          captchaRequired: state.captchaRequired,
        },
        503
      );
    }
    if (verdict === "bad") {
      return failure(
        ip,
        "That code did not match. Please enter the current code from your authenticator app.",
        { twoFactorRequired: true }
      );
    }
  }

  await recordGuardSuccess(ip);
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, makeAdminToken(await getAdminSessionVersion()), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
  });
  return res;
}

export async function DELETE() {
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0,
  });
  return res;
}
