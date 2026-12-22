import { clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { getGuardState, makeCaptcha } from "@/lib/loyalty/login-guard";

export const dynamic = "force-dynamic";

// Issues a fresh self-hosted math CAPTCHA for the admin login form.
// The answer is never sent to the client; the token is HMAC-signed,
// single-use, and expires in 2 minutes. Rate-limited per IP so the
// endpoint cannot be used to harvest questions in bulk.
export async function GET(req: Request) {
  const ip = clientIp(req);
  if (await dbRateLimited(`admin-captcha:${ip}`, 30)) {
    return json({ ok: false, message: "Too many requests. Please wait a minute and try again." }, 429);
  }
  const state = await getGuardState(ip);
  const { question, token } = makeCaptcha();
  return json({ ok: true, captchaRequired: state.captchaRequired, question, token });
}
