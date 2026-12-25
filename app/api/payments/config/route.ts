import { json } from "@/lib/loyalty/http";
import { razorpayConfigured } from "@/lib/payments/razorpay";
import { getStoreSettings } from "@/lib/orders";
import { loyaltyConfig } from "@/lib/loyalty/config";

export const dynamic = "force-dynamic";

// Tells the bag whether online payment is available (keys present in
// env) plus the configured delivery/minimum/coupon thresholds the bag
// progress hints need. Amounts are re-priced on the server at checkout.
export async function GET() {
  const store = await getStoreSettings();
  return json({
    ok: true,
    configured: razorpayConfigured(),
    delivery: store.delivery,
    minimumOrder: store.minimumOrder,
    giftWrapFee: store.giftWrapFee,
    windows: store.windows,
    coupon: { value: loyaltyConfig.couponValue, minOrder: loyaltyConfig.couponMinOrder },
  });
}
