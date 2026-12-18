import { isAdmin } from "@/lib/loyalty/admin-auth";
import { generateBatch } from "@/lib/loyalty/service";
import { bad, json } from "@/lib/loyalty/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isAdmin()) return bad("Login karo pehle.", 401);
  let body: { count?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const count = Number(body.count);
  if (!Number.isInteger(count) || count < 1 || count > 500) return bad("Count 1 se 500 ke beech rakho.");
  try {
    const { batchId, codes } = await generateBatch(count);
    return json({ ok: true, batchId, codes });
  } catch (e) { console.error("[loyalty] batch failed", e); return bad("Batch nahi ban paya.", 500); }
}
