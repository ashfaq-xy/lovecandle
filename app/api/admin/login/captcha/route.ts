import { json } from "@/lib/loyalty/http";
import { getGuardState, makeCaptcha } from "@/lib/loyalty/login-guard";

export const dynamic = "force-dynamic";

// Issues a fresh self-hosted math CAPTCHA for the admin login form.
// The answer is never sent to the client; the token is HMAC-signed and
// expires in 5 minutes.
export async function GET() {
  const state = await getGuardState();
  const { question, token } = makeCaptcha();
  return json({ ok: true, captchaRequired: state.captchaRequired, question, token });
}
