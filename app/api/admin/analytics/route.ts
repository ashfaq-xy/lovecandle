import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { adminAnalytics } from "@/lib/round4";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, analytics: await adminAnalytics() });
  } catch (e) {
    logError("[admin] analytics load failed", e);
    return bad("Could not load the analytics.", 500);
  }
}
