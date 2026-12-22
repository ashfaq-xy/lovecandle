import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { getDeliverySettings, setDeliverySettings } from "@/lib/orders";

export const dynamic = "force-dynamic";

// Delivery charge settings: flat fee + free-delivery threshold.
// Both 0 = not set yet (checkout says delivery is confirmed on WhatsApp).
export async function GET() {
  if (!isAdmin()) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, delivery: await getDeliverySettings() });
  } catch (e) {
    console.error("[admin] settings load failed", e);
    return bad("Could not load the settings.", 500);
  }
}

export async function POST(req: Request) {
  if (!isAdmin()) return bad("Please sign in first.", 401);
  let body: { flatFee?: unknown; freeAbove?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const flatFee = Number(body.flatFee);
  const freeAbove = Number(body.freeAbove);
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100000;
  if (!valid(flatFee) || !valid(freeAbove)) {
    return bad("Please enter delivery amounts of ₹0 or more.");
  }
  const settings = {
    flatFee: Math.round(flatFee * 100) / 100,
    freeAbove: Math.round(freeAbove * 100) / 100,
  };
  try {
    await setDeliverySettings(settings);
    return json({ ok: true, delivery: settings });
  } catch (e) {
    console.error("[admin] settings save failed", e);
    return bad("Could not save the delivery settings. Please try again.", 500);
  }
}
