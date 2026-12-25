import { isAdmin } from "@/lib/loyalty/admin-auth";
import { dashboard, deleteCustomer, redeemCoupon, verifyCoupon, customersCsv, customersList } from "@/lib/loyalty/service";
import { bad, json, validCodeFormat, validPhone } from "@/lib/loyalty/http";
import { NextResponse } from "next/server";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// GET: dashboard stats, or ?csv=1 for consented-customer export
export async function GET(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const url = new URL(req.url);
  try {
    if (url.searchParams.get("csv") === "1") {
      const csv = await customersCsv();
      return new NextResponse(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="lovecandle-customers.csv"' } });
    }
    if (url.searchParams.get("list") === "1") return json({ ok: true, customers: await customersList() });
    return json({ ok: true, ...(await dashboard()) });
  } catch (e) { logError("[loyalty] dashboard failed", e); return bad("Could not load the data.", 500); }
}

// POST: { action: "verify" | "redeem", code } or { action: "delete-customer", phone }
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { action?: unknown; code?: unknown; phone?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    if (body.action === "delete-customer") {
      if (!validPhone(body.phone)) return bad("Please enter a valid phone number.");
      const deleted = await deleteCustomer(body.phone);
      return json({ ok: true, deleted });
    }
    if (!validCodeFormat(body.code)) return bad("Please enter the coupon code in the correct format.");
    if (body.action === "verify") return json({ ok: true, result: await verifyCoupon(body.code) });
    if (body.action === "redeem") return json({ ok: true, result: await redeemCoupon(body.code) });
    return bad("Unknown action.");
  } catch (e) { logError("[loyalty] coupon action failed", e); return bad("Something went wrong.", 500); }
}
