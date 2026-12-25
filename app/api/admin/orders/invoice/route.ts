import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad } from "@/lib/loyalty/http";
import { getOrderById, orderNumberOf } from "@/lib/orders";
import { getLegalSettings } from "@/lib/legal-settings";
import { buildOrderPdf } from "@/lib/invoice";

export const dynamic = "force-dynamic";

// GET /api/admin/orders/invoice?id=<order id>&type=invoice|packing
export async function GET(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const type = url.searchParams.get("type") === "packing" ? "packing" : "invoice";
  const order = id ? await getOrderById(id).catch(() => null) : null;
  if (!order) return bad("This order was not found.", 404);
  const pdf = await buildOrderPdf(order, await getLegalSettings(), type);
  const name = type === "packing"
    ? `packing-slip-${orderNumberOf(order.id)}.pdf`
    : `invoice-${(order.invoiceNo ?? orderNumberOf(order.id)).replace(/\//g, "-")}.pdf`;
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
