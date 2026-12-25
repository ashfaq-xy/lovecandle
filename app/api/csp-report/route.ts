export const dynamic = "force-dynamic";

// Receives Content-Security-Policy violation reports while the policy is
// report-only (see middleware.ts). Logs a truncated summary to the
// function logs and answers 204; stores nothing.
export async function POST(req: Request) {
  try {
    const text = (await req.text()).slice(0, 4000);
    let summary = text;
    try {
      const j = JSON.parse(text) as Record<string, unknown>;
      const r = (j["csp-report"] ?? j) as Record<string, unknown>;
      summary = JSON.stringify({
        directive: r["violated-directive"] ?? r["effectiveDirective"],
        blocked: r["blocked-uri"] ?? r["blockedURL"],
        page: r["document-uri"] ?? r["documentURL"],
      });
    } catch { /* keep truncated raw text */ }
    console.warn(JSON.stringify({ event: "csp_report", report: summary.slice(0, 1000) }));
  } catch { /* a report endpoint must never error visibly */ }
  return new Response(null, { status: 204 });
}
