import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { listOrders } from "@/lib/orders";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// GET: recent online orders with customer + delivery details.
// 500 rows: the admin list paginates client-side (25/page) and search
// covers the whole set, so older orders stay findable.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, orders: await listOrders(500) });
  } catch (e) {
    logError("[admin] orders load failed", e);
    return bad("Could not load the orders.", 500);
  }
}
