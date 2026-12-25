import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import { buildCardsPdf } from "@/lib/loyalty/pdf";
import { bad, validCodeFormat } from "@/lib/loyalty/http";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { codes?: unknown; batchId?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  if (!Array.isArray(body.codes) || !body.codes.length || body.codes.length > 500 || !body.codes.every(validCodeFormat)) {
    return bad("The codes are not valid.");
  }
  try {
    const bytes = await buildCardsPdf(body.codes.map((c) => String(c).trim().toUpperCase()));
    const name = typeof body.batchId === "string" ? body.batchId : "cards";
    return new NextResponse(Buffer.from(bytes), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="lovecandle-${name}.pdf"` },
    });
  } catch (e) { logError("[loyalty] pdf failed", e); return bad("Could not create the PDF.", 500); }
}
