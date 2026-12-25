import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { emailTemplate, type EmailKind } from "@/lib/round4-core";
import { customerEmailConfigured } from "@/lib/order-notify";

export const dynamic = "force-dynamic";

// Preview of the customer email templates with sample order facts.
// Sending stays off until email is configured in hosting settings.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const sample = {
    orderNumber: "LC-SAMPLE01", customerName: "Sample Customer", total: 450,
    trackingUrl: "https://lovecandle.in/order-status", awbCode: "AWB123456",
    lines: [{ name: "Jar Candle", qty: 1, lineTotal: 350 }],
  };
  const kinds: EmailKind[] = ["confirmation", "shipped", "delivered"];
  return json({
    ok: true,
    configured: customerEmailConfigured(),
    templates: kinds.map((kind) => ({ kind, ...emailTemplate(kind, sample) })),
  });
}
