import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { setFulfilment } from "@/lib/round4";
import { isFulfilmentStatus, isRefundStatus } from "@/lib/round4-core";
import { getOrderById } from "@/lib/orders";
import { sendCustomerEmail } from "@/lib/order-notify";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { ids: string[], status, returnNote?, refundStatus? }
// Moves orders through the fulfilment flow (single or bulk). Invalid
// transitions are skipped and reported, never forced.
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { ids?: unknown; status?: unknown; returnNote?: unknown; refundStatus?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const ids = Array.isArray(body.ids)
    ? body.ids.filter((x): x is string => typeof x === "string").slice(0, 100) : [];
  if (!ids.length) return bad("Please select at least one order.");
  if (!isFulfilmentStatus(body.status)) return bad("Please choose a valid order status.");
  const refundStatus = body.refundStatus === undefined ? undefined
    : isRefundStatus(body.refundStatus) ? body.refundStatus : null;
  if (refundStatus === null) return bad("Please choose a valid refund status.");
  const returnNote = typeof body.returnNote === "string"
    ? body.returnNote.trim().slice(0, 500) : undefined;
  try {
    const result = await setFulfilment(ids, body.status, { returnNote, refundStatus });
    // Customer email goes out only when email is configured and the
    // order carries an address; WhatsApp templates stay the default.
    if (body.status === "shipped" || body.status === "delivered") {
      for (const id of result.updated) {
        const o = await getOrderById(id).catch(() => null);
        if (o) await sendCustomerEmail(body.status, o,
          (o.customer as { email?: string }).email).catch(() => false);
      }
    }
    return json({ ok: true, ...result });
  } catch (e) {
    logError("[admin] fulfilment update failed", e);
    return bad("Could not update the order status. Please try again.", 500);
  }
}
