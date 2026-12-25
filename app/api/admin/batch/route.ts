import { isAdmin } from "@/lib/loyalty/admin-auth";
import { generateBatch } from "@/lib/loyalty/service";
import { bad, json } from "@/lib/loyalty/http";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { count?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const count = Number(body.count);
  if (!Number.isInteger(count) || count < 1 || count > 500) return bad("Please enter a count between 1 and 500.");
  try {
    const { batchId, codes } = await generateBatch(count);
    return json({ ok: true, batchId, codes });
  } catch (e) { logError("[loyalty] batch failed", e); return bad("Could not create the batch.", 500); }
}
