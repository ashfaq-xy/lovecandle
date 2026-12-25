import { bad, json, clientIp } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { validateWaitlist } from "@/lib/round4-core";
import { joinWaitlist } from "@/lib/round4";
import { getProducts } from "@/lib/products-server";
import { displayName, inStock } from "@/lib/products";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// Notify-me for out-of-stock candles: phone + explicit WhatsApp
// consent, rate-limited, one entry per phone per candle.
export async function POST(req: Request) {
  if (await dbRateLimited(`waitlist:${clientIp(req)}`, 10)) {
    return bad("Too many requests. Please wait a few minutes and try again.", 429);
  }
  let body: unknown;
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const v = validateWaitlist(body);
  if (!v.ok) return bad(v.message);
  try {
    const catalogue = await getProducts();
    const p = catalogue.find((x) => x.id === v.productId);
    if (!p) return bad("This candle was not found. Please refresh the page.");
    if (inStock(p)) {
      return json({
        ok: true, already: false,
        message: `${displayName(p)} is in stock right now — you can order it straight away.`,
      });
    }
    const r = await joinWaitlist(v.productId, v.phone);
    return json({
      ok: true, already: r === "already",
      message: r === "already"
        ? "You are already on the list for this candle. We will message you on WhatsApp when it is back."
        : "Done — we will message you on WhatsApp when this candle is back in stock.",
    });
  } catch (e) {
    logError("[waitlist] join failed", e);
    return bad("Could not save your number just now. Please try again, or message us on WhatsApp.", 500);
  }
}
