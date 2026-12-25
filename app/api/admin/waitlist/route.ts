import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { listWaitlist, markWaitlistNotified } from "@/lib/round4";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, waitlist: await listWaitlist() });
  } catch (e) {
    logError("[admin] waitlist load failed", e);
    return bad("Could not load the waitlist.", 500);
  }
}

// POST { id } — mark a waitlist customer as messaged.
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { id?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return bad("Please choose a waitlist entry.");
  try {
    const done = await markWaitlistNotified(id);
    if (!done) return bad("This entry was not found. Please refresh the page.", 404);
    return json({ ok: true });
  } catch (e) {
    logError("[admin] waitlist update failed", e);
    return bad("Could not update the waitlist. Please try again.", 500);
  }
}
