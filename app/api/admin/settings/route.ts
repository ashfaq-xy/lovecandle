import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { getStoreSettings, setStoreSettings } from "@/lib/orders";
import { orderNotifyConfigured } from "@/lib/order-notify";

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
    });
  } catch (e) {
    console.error("[admin] settings load failed", e);
    return bad("Could not load the settings.", 500);
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { flatFee?: unknown; freeAbove?: unknown; minimumOrder?: unknown; deliveryConfigured?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const flatFee = Number(body.flatFee);
  const freeAbove = Number(body.freeAbove);
  const minimumOrder = body.minimumOrder === undefined ? 0 : Number(body.minimumOrder);
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100000;
  if (!valid(flatFee) || !valid(freeAbove) || !valid(minimumOrder)) {
    return bad("Please enter amounts of ₹0 or more.");
  }
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const settings = {
    delivery: {
      flatFee: round2(flatFee),
      freeAbove: round2(freeAbove),
      // Saving a fee/threshold, or ticking explicit free delivery,
      // marks delivery configured and opens online payment.
      configured: body.deliveryConfigured === true || flatFee > 0 || freeAbove > 0,
    },
    minimumOrder: round2(minimumOrder),
  };
  try {
    await setStoreSettings(settings);
    return json({ ok: true, delivery: settings.delivery, minimumOrder: settings.minimumOrder });
  } catch (e) {
    console.error("[admin] settings save failed", e);
    return bad("Could not save the delivery settings. Please try again.", 500);
  }
}
