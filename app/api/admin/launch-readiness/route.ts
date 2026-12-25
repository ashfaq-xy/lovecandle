import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { getStoreSettings } from "@/lib/orders";
import { getProducts } from "@/lib/products-server";
import { EMPTY_LEGAL, getLegalSettings } from "@/lib/legal-settings";
import { orderNotifyConfigured } from "@/lib/order-notify";
import { pendingReviewCount } from "@/lib/reviews";
import { shiprocketConfigured } from "@/lib/shiprocket";
import { launchChecks } from "@/lib/round3-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// One-screen launch checklist for the admin Overview.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    const [store, catalogue, legal, reviewsPending] = await Promise.all([
      getStoreSettings(), getProducts(), getLegalSettings(), pendingReviewCount(),
    ]);
    const notify = orderNotifyConfigured();
    const checks = launchChecks({
      deliveryConfigured: store.delivery.configured,
      deliveryFlatFee: store.delivery.flatFee,
      minimumOrder: store.minimumOrder,
      fragranceFilled: catalogue.filter((p) => (p.fragranceNotes ?? "").trim()).length,
      productCount: catalogue.length,
      photosFilled: catalogue.filter((p) => p.images.length > 0).length,
      legalFilled: Object.values(legal).filter((v) => v.trim()).length,
      legalTotal: Object.keys(EMPTY_LEGAL).length,
      notifyConfigured: notify.webhook || notify.email,
      shiprocketConfigured: shiprocketConfigured().configured,
      reviewsPending,
      giftWrapFee: store.giftWrapFee,
      stockTracked: catalogue.filter((p) => p.stockQty != null).length,
    });
    return json({ ok: true, checks });
  } catch (e) {
    logError("[admin] launch readiness failed", e);
    return bad("Could not load the launch checklist.", 500);
  }
}
