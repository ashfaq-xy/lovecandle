import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { subscribeNewsletter } from "@/lib/orders";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { email } → saves the signup (duplicates are a friendly no-op).
export async function POST(req: Request) {
  if (await dbRateLimited(`newsletter:${clientIp(req)}`, 10)) return bad("Too many attempts. Please try again in a little while.", 429);
  let body: { email?: unknown; marketingConsent?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return bad("Please enter a valid email address.");
  }
  if (body.marketingConsent !== true) {
    return bad("Please tick the box to confirm you would like our newsletter emails.");
  }
  try {
    const result = await subscribeNewsletter(email, true);
    return json({ ok: true, already: result === "already" });
  } catch (e) {
    logError("[newsletter] subscribe failed", e);
    return bad("Could not save your signup. Please try again.", 500);
  }
}
