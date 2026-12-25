import { cookies } from "next/headers";
import { savePhone } from "@/lib/loyalty/service";
import { hashCode } from "@/lib/loyalty/crypto";
import { claimCookieName } from "@/lib/loyalty/admin-auth";
import { bad, clientIp, json, validCodeFormat, validPhone } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (await dbRateLimited(`phone:${clientIp(req)}`, 15)) return bad("Please try again in a little while.", 429);
  let body: { code?: unknown; phone?: unknown; consent?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (!validCodeFormat(body.code)) return bad("The code is not valid.");
  if (!validPhone(body.phone)) return bad("Please enter a valid 10-digit mobile number.");
  if (body.consent !== true) return bad("Please tick the consent box so we may save your number for offers.");
  const cookie = (await cookies()).get(claimCookieName(hashCode(body.code)))?.value;
  try {
    const ok = await savePhone(body.code, body.phone, true, cookie);
    // One generic message: do not reveal whether the card/cookie matched.
    return ok ? json({ ok: true }) : bad("We could not save this number. Please scan your card again on this phone and try once more.", 403);
  } catch (e) { logError("[loyalty] phone save failed", e); return bad("Could not save. Please try again.", 500); }
}
