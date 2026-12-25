import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { lookupOrderForCustomer } from "@/lib/orders";
import { GENERIC_LOOKUP_ERROR, parseLookupPhone, parseOrderNumber } from "@/lib/round2-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { orderNumber: "LC-XXXXXXXX", phone } → safe order view (no
// address or other PII). Every miss — wrong format, wrong phone, no such
// order — returns the same generic message so order numbers cannot be
// enumerated. Rate-limited per IP.
export async function POST(req: Request) {
  if (await dbRateLimited(`order-lookup:${clientIp(req)}`, 10)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: { orderNumber?: unknown; phone?: unknown };
  try { body = await req.json(); } catch { return bad(GENERIC_LOOKUP_ERROR, 404); }
  const prefix = parseOrderNumber(body.orderNumber);
  const phone = parseLookupPhone(body.phone);
  if (!prefix || !phone) return bad(GENERIC_LOOKUP_ERROR, 404);
  try {
    const order = await lookupOrderForCustomer(prefix, phone);
    if (!order) return bad(GENERIC_LOOKUP_ERROR, 404);
    return json({ ok: true, order });
  } catch (e) {
    logError("[orders] lookup failed", e);
    return bad(GENERIC_LOOKUP_ERROR, 404);
  }
}
