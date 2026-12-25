import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { priceOrder, PricingError } from "@/lib/payments/pricing";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { items: [{id, q}], coupon? } → server-computed totals (no order created).
export async function POST(req: Request) {
  if (await dbRateLimited(`pay-quote:${clientIp(req)}`, 60)) return bad("Too many attempts. Please wait a little and try again.", 429);
  let body: { items?: unknown; coupon?: unknown; giftWrap?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    const p = await priceOrder(body.items, body.coupon, { giftWrap: body.giftWrap === true });
    return json({ ok: true, subtotal: p.subtotal, discount: p.discount, delivery: p.delivery, deliveryConfigured: p.deliveryConfigured, total: p.total, coupon: p.coupon, minimumOrder: p.minimumOrder, minimumShortfall: p.minimumShortfall, giftWrapFee: p.giftWrapFee });
  } catch (e) {
    if (e instanceof PricingError) return bad(e.message, e.status);
    logError("[payments] quote failed", e);
    return bad("Could not check the total. Please try again.", 500);
  }
}
