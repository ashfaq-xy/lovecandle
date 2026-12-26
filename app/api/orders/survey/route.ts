import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { findOrderForCustomer, saveOrderSurvey } from "@/lib/orders";
import { GENERIC_LOOKUP_ERROR, parseLookupPhone, parseOrderNumber } from "@/lib/round2-core";
import { validateSurvey } from "@/lib/reel8-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { orderNumber, phone, source?, boughtFor? } — the optional
// two-question survey shown ONLY on the thank-you page after a
// successful payment. Verified by order number + phone like the
// receipt, and saveOrderSurvey refuses unpaid orders, so nothing can
// be attached before payment or at checkout.
export async function POST(req: Request) {
  if (await dbRateLimited(`survey:${clientIp(req)}`, 20)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: { orderNumber?: unknown; phone?: unknown; source?: unknown; boughtFor?: unknown };
  try { body = await req.json(); } catch { return bad(GENERIC_LOOKUP_ERROR, 404); }
  const prefix = parseOrderNumber(body.orderNumber);
  const phone = parseLookupPhone(body.phone);
  const answers = validateSurvey(body);
  if (!prefix || !phone || !answers) return bad(GENERIC_LOOKUP_ERROR, 404);
  try {
    const order = await findOrderForCustomer(prefix, phone);
    if (!order || order.status !== "paid") return bad(GENERIC_LOOKUP_ERROR, 404);
    const saved = await saveOrderSurvey(order.id, answers.source, answers.boughtFor);
    if (!saved) return bad(GENERIC_LOOKUP_ERROR, 404);
    return json({ ok: true });
  } catch (e) {
    logError("[orders] survey failed", e);
    return bad(GENERIC_LOOKUP_ERROR, 404);
  }
}
