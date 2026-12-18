import { savePhone } from "@/lib/loyalty/service";
import { bad, clientIp, json, rateLimited, recordHit, validCodeFormat, validPhone } from "@/lib/loyalty/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = `phone:${clientIp(req)}`;
  if (rateLimited(key, 15, 15)) return bad("Thodi der baad try karo.", 429);
  recordHit(key);
  let body: { code?: unknown; phone?: unknown; consent?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (!validCodeFormat(body.code)) return bad("Code sahi nahi hai.");
  if (!validPhone(body.phone)) return bad("Sahi 10-digit mobile number dalo.");
  try {
    const ok = await savePhone(body.code, body.phone, body.consent === true);
    return ok ? json({ ok: true }) : bad("Code nahi mila.", 404);
  } catch (e) { console.error("[loyalty] phone save failed", e); return bad("Save nahi ho paya.", 500); }
}
