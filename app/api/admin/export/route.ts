import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad } from "@/lib/loyalty/http";
import { backupCsv, backupExport, gstRegisterCsv } from "@/lib/round4";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// GET ?type=gst&month=YYYY-MM | ?type=backup-json | ?type=backup-csv
// Admin-only downloads. Exports use allow-listed fields; secrets and
// coupon/QR hashes are never included.
export async function GET(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "";
  try {
    if (type === "gst") {
      const month = url.searchParams.get("month") ?? "";
      if (!/^\d{4}-\d{2}$/.test(month)) return bad("Please choose a month (YYYY-MM).");
      const csv = await gstRegisterCsv(month);
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="love-candle-gst-register-${month}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (type === "backup-json" || type === "backup-csv") {
      const data = await backupExport();
      const stamp = new Date().toISOString().slice(0, 10);
      if (type === "backup-json") {
        return new Response(JSON.stringify(data, null, 2), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="love-candle-backup-${stamp}.json"`,
            "Cache-Control": "no-store",
          },
        });
      }
      return new Response(backupCsv(data), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="love-candle-orders-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return bad("Please choose an export type.");
  } catch (e) {
    logError("[admin] export failed", e);
    return bad("Could not prepare the export. Please try again.", 500);
  }
}
