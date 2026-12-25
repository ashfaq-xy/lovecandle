import { bad, clientIp } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { findOrderForCustomer, orderNumberOf } from "@/lib/orders";
import { getLegalSettings } from "@/lib/legal-settings";
import { buildOrderPdf } from "@/lib/invoice";
import { GENERIC_LOOKUP_ERROR, parseLookupPhone, parseOrderNumber } from "@/lib/round2-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { orderNumber, phone } → invoice/receipt PDF for that order only.
export async function POST(req: Request) {
  if (await dbRateLimited(`receipt:${clientIp(req)}`, 10)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: { orderNumber?: unknown; phone?: unknown };
  try { body = await req.json(); } catch { return bad(GENERIC_LOOKUP_ERROR, 404); }
  const prefix = parseOrderNumber(body.orderNumber);
  const phone = parseLookupPhone(body.phone);
  if (!prefix || !phone) return bad(GENERIC_LOOKUP_ERROR, 404);
  try {
    const order = await findOrderForCustomer(prefix, phone);
    if (!order) return bad(GENERIC_LOOKUP_ERROR, 404);
    const pdf = await buildOrderPdf(order, await getLegalSettings(), "invoice");
    const name = `invoice-${(order.invoiceNo ?? orderNumberOf(order.id)).replace(/\//g, "-")}.pdf`;
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    logError("[orders] receipt failed", e);
    return bad(GENERIC_LOOKUP_ERROR, 404);
  }
}
