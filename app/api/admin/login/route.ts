import { NextResponse } from "next/server";
import { makeAdminToken, safeEqual } from "@/lib/loyalty/crypto";
import { ADMIN_COOKIE } from "@/lib/loyalty/admin-auth";
import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import {
  beginLoginAttempt,
  getGuardState,
  recordGuardFailure,
  recordGuardSuccess,
  releaseLoginAttempt,
  takeLoginToken,
  verifyCaptcha,
} from "@/lib/loyalty/login-guard";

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

export async function POST(req: Request) {
  const ip = clientIp(req);

  // 1) Per-IP flood caps: DB-backed limiter + token bucket (429).
  if (await dbRateLimited(`admin-login:${ip}`, 30)) {
    const state = await getGuardState(ip);
    return tooMany(60, state.captchaRequired);
  }
  const token = takeLoginToken(ip);
  if (!token.ok) {
    const state = await getGuardState(ip);
    return tooMany(token.retryAfter, state.captchaRequired);
  }

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return bad("Admin sign-in is not configured.", 500);
  let body: { password?: unknown; captchaToken?: unknown; captchaAnswer?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }

  // 2) Atomic attempt gate: claims the single in-flight slot for this
  //    account+IP and applies exponential backoff. Parallel bursts and
  //    multi-IP guessing cannot slip past; the account is never
  //    permanently locked, and another IP's failures do not slow the
  //    real admin down (they only trigger the CAPTCHA).
  const state = await beginLoginAttempt(ip);
  if (state.retryAfter > 0) return tooMany(state.retryAfter, state.captchaRequired);

  // 3) After 3 failures a CAPTCHA must be solved before the password is
  //    even checked. A wrong CAPTCHA counts as a failure too, so guessing
  //    the small math answer is slowed by the same backoff.
  if (state.captchaRequired && !(await verifyCaptcha(body.captchaToken, body.captchaAnswer))) {
    const next = await recordGuardFailure(ip);
    return json(
      {
        ok: false,
        message: "Please solve the verification question correctly and try again.",
        retryAfter: next.retryAfter,
        captchaRequired: true,
      },
      401
    );
  }

  if (typeof body.password !== "string" || !safeEqual(body.password, expected)) {
    const next = await recordGuardFailure(ip);
    return json(
      {
        ok: false,
        message: "Incorrect password.",
        retryAfter: next.retryAfter,
        captchaRequired: next.captchaRequired,
      },
      401
    );
  }

  await recordGuardSuccess(ip);
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, makeAdminToken(), {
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
