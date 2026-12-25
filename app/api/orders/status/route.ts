import { bad, json } from "@/lib/loyalty/http";
import { getOrderByRazorpayId, orderNumberOf } from "@/lib/orders";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// GET ?razorpayOrderId=... — lets the bag check whether a payment that
// was in flight when the browser closed actually landed, so the
// customer is never asked to pay twice for the same bag.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("razorpayOrderId") || "";
  if (!id || id.length > 100) return bad("Invalid request");
  try {
    const rec = await getOrderByRazorpayId(id);
    if (!rec) return json({ ok: true, found: false });
    return json({
      ok: true,
      found: true,
      status: rec.status,
      orderNumber: orderNumberOf(rec.id),
      total: rec.total,
      paymentId: rec.paymentId,
    });
  } catch (e) {
    logError("[orders] status check failed", e);
    return json({ ok: false, message: "Could not check the order status." }, 500);
  }
}
