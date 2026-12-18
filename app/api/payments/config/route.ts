import { json } from "@/lib/loyalty/http";
import { razorpayConfigured } from "@/lib/payments/razorpay";

export const dynamic = "force-dynamic";

// Tells the bag whether online payment is available (keys present in env).
export async function GET() {
  return json({ ok: true, configured: razorpayConfigured() });
}
