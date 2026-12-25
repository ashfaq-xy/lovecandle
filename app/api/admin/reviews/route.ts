import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { listReviews, moderateReview } from "@/lib/reviews";
import { products, displayName } from "@/lib/products";
import { revalidatePath } from "next/cache";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    const reviews = await listReviews();
    return json({
      ok: true,
      reviews: reviews.map((r) => ({
        ...r,
        productName: displayName(products.find((p) => p.id === r.productId) ?? { name: r.productId } as never),
      })),
    });
  } catch (e) {
    logError("[admin] reviews load failed", e);
    return bad("Could not load the reviews.", 500);
  }
}

// POST { id, status: "approved" | "rejected" }
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { id?: unknown; status?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const id = typeof body.id === "string" ? body.id : "";
  const status = body.status === "approved" || body.status === "rejected" ? body.status : null;
  if (!id || !status) return bad("Please choose approve or reject.");
  try {
    const done = await moderateReview(id, status);
    if (!done) return bad("This review was not found. Please refresh the page.", 404);
    revalidatePath("/shop", "layout");
    return json({ ok: true, status });
  } catch (e) {
    logError("[admin] review moderation failed", e);
    return bad("Could not update the review. Please try again.", 500);
  }
}
