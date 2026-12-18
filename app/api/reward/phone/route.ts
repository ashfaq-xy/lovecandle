import { savePhone } from "@/lib/loyalty/service";
import { bad, clientIp, json, rateLimited, recordHit, validCodeFormat, validPhone } from "@/lib/loyalty/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = `phone:${clientIp(req)}`;
  if (rateLimited(key, 15, 15)) return bad("Please try again in a little while.", 429);
  recordHit(key);
  let body: { code?: unknown; phone?: unknown; consent?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (!validCodeFormat(body.code)) return bad("The code is not valid.");
  if (!validPhone(body.phone)) return bad("Please enter a valid 10-digit mobile number.");
  try {
    const ok = await savePhone(body.code, body.phone, body.consent === true);
    return ok ? json({ ok: true }) : bad("Code not found.", 404);
  } catch (e) { console.error("[loyalty] phone save failed", e); return bad("Could not save. Please try again.", 500); }
}
