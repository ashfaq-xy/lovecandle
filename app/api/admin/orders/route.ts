import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { listOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

// GET: recent online orders with customer + delivery details.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, orders: await listOrders(50) });
  } catch (e) {
    console.error("[admin] orders load failed", e);
    return bad("Could not load the orders.", 500);
  }
}
