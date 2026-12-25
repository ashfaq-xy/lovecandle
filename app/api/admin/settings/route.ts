import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { getStoreSettings, setStoreSettings } from "@/lib/orders";
import { orderNotifyConfigured } from "@/lib/order-notify";
import { EMPTY_LEGAL, getLegalSettings, setLegalSettings, LEGAL_CACHE_TAG, type LegalSettings } from "@/lib/legal-settings";
import { revalidatePath, revalidateTag } from "next/cache";
import { shiprocketConfigured } from "@/lib/shiprocket";
import { DEFAULT_DELIVERY_WINDOWS } from "@/lib/round3-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// Delivery charge settings: flat fee + free-delivery threshold.
// Both 0 = not set yet (checkout says delivery is confirmed on WhatsApp).
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    const store = await getStoreSettings();
    return json({
      ok: true,
      delivery: store.delivery,
      minimumOrder: store.minimumOrder,
      notify: orderNotifyConfigured(),
      giftWrapFee: store.giftWrapFee,
      windows: store.windows,
      shiprocket: shiprocketConfigured(),
      legal: await getLegalSettings(),
    });
  } catch (e) {
    logError("[admin] settings load failed", e);
    return bad("Could not load the settings.", 500);
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { flatFee?: unknown; freeAbove?: unknown; minimumOrder?: unknown; deliveryConfigured?: unknown; giftWrapFee?: unknown; windows?: Record<string, unknown>; legal?: Partial<Record<keyof LegalSettings, unknown>> };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const flatFee = Number(body.flatFee);
  const freeAbove = Number(body.freeAbove);
  const minimumOrder = body.minimumOrder === undefined ? 0 : Number(body.minimumOrder);
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100000;
  if (!valid(flatFee) || !valid(freeAbove) || !valid(minimumOrder)) {
    return bad("Please enter amounts of ₹0 or more.");
  }
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const current = await getStoreSettings().catch(() => null);
  const giftWrapFee = body.giftWrapFee === undefined
    ? (current?.giftWrapFee ?? 0) : Number(body.giftWrapFee);
  if (!valid(giftWrapFee)) return bad("Please enter a gift wrap price of ₹0 or more. ₹0 keeps gift wrap off.");
  const clampDays = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(60, Math.max(0, Math.round(n))) : fallback;
  };
  const w = body.windows ?? {};
  const base = current?.windows ?? DEFAULT_DELIVERY_WINDOWS;
  const windows = {
    dispatchMin: clampDays(w.dispatchMin, base.dispatchMin),
    dispatchMax: clampDays(w.dispatchMax, base.dispatchMax),
    transitMin: clampDays(w.transitMin, base.transitMin),
    transitMax: clampDays(w.transitMax, base.transitMax),
  };
  if (windows.dispatchMax < windows.dispatchMin || windows.transitMax < windows.transitMin) {
    return bad("Delivery windows: the second number must be the same as or larger than the first.");
  }
  const settings = {
    delivery: {
      flatFee: round2(flatFee),
      freeAbove: round2(freeAbove),
      // Saving a fee/threshold, or ticking explicit free delivery,
      // marks delivery configured and opens online payment.
      configured: body.deliveryConfigured === true || flatFee > 0 || freeAbove > 0,
    },
    minimumOrder: round2(minimumOrder),
    giftWrapFee: round2(giftWrapFee),
    windows,
  };
  try {
    await setStoreSettings(settings);
    let legal: LegalSettings | undefined;
    if (body.legal && typeof body.legal === "object") {
      legal = { ...EMPTY_LEGAL };
      (Object.keys(EMPTY_LEGAL) as Array<keyof LegalSettings>).forEach((k) => {
        const v = body.legal?.[k];
        legal![k] = typeof v === "string" ? v : "";
      });
      await setLegalSettings(legal);
      revalidateTag(LEGAL_CACHE_TAG);
      revalidatePath("/", "layout");
    }
    return json({ ok: true, delivery: settings.delivery, minimumOrder: settings.minimumOrder, giftWrapFee: settings.giftWrapFee, windows: settings.windows, legal });
  } catch (e) {
    logError("[admin] settings save failed", e);
    return bad("Could not save the delivery settings. Please try again.", 500);
  }
}
