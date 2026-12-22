import { NextResponse } from "next/server";
import { makeAdminToken, safeEqual } from "@/lib/loyalty/crypto";
import { ADMIN_COOKIE } from "@/lib/loyalty/admin-auth";
import { bad, clearFails, clientIp, json, recordFail, recordHit } from "@/lib/loyalty/http";
import {
  getGuardState,
  recordGuardFailure,
  recordGuardSuccess,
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
  const key = `admin-login:${ip}`;

  // 1) Per-IP token bucket: caps request floods (429 + Retry-After).
  const token = takeLoginToken(ip);
  if (!token.ok) {
    const state = await getGuardState();
    return tooMany(token.retryAfter, state.captchaRequired);
  }
  recordHit(key);

  // 2) Account-based guard: exponential backoff after each failure.
  //    The account is slowed down, never permanently locked.
  const state = await getGuardState();
  if (state.retryAfter > 0) return tooMany(state.retryAfter, state.captchaRequired);

  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return bad("ADMIN_PASSWORD is not set (server configuration).", 500);
  let body: { password?: unknown; captchaToken?: unknown; captchaAnswer?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }

  // 3) After 3 failures a CAPTCHA must be solved before the password is
  //    even checked. A wrong CAPTCHA counts as a failure too, so guessing
  //    the small math answer is slowed by the same backoff.
  if (state.captchaRequired && !verifyCaptcha(body.captchaToken, body.captchaAnswer)) {
    recordFail(key);
    const next = await recordGuardFailure();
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
    recordFail(key);
    const next = await recordGuardFailure();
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

  clearFails(key);
  await recordGuardSuccess();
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
