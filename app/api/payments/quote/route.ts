import { bad, json, clientIp, rateLimited, recordHit } from "@/lib/loyalty/http";
import { priceOrder, PricingError } from "@/lib/payments/pricing";

export const dynamic = "force-dynamic";

// POST { items: [{id, q}], coupon? } → server-computed totals (no order created).
// Used by the bag to show the coupon discount before payment.
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (rateLimited(`pay-quote:${ip}`, 60, 60)) return bad("Too many attempts. Please wait a little and try again.", 429);
  recordHit(`pay-quote:${ip}`);
  let body: { items?: unknown; coupon?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    const p = await priceOrder(body.items, body.coupon);
    return json({ ok: true, subtotal: p.subtotal, discount: p.discount, paymentFee: p.paymentFee, total: p.total, coupon: p.coupon });
  } catch (e) {
    if (e instanceof PricingError) return bad(e.message, e.status);
    console.error("[payments] quote failed", e);
    return bad("Could not check the total. Please try again.", 500);
  }
}
