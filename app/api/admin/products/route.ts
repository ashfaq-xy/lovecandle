import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { products as baseProducts, displayName } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import { getOverrides, setOverride } from "@/lib/product-overrides";

export const dynamic = "force-dynamic";

const MAX_PRICE = 100000;

// GET: merged catalogue (JSON + overrides) for the Prices section.
export async function GET() {
  if (!isAdmin()) return bad("Please sign in first.", 401);
  try {
    const [merged, overrides] = await Promise.all([getProducts(), getOverrides()]);
    return json({
      ok: true,
      products: merged.map((p) => ({
        id: p.id,
        name: displayName(p),
        price: p.price,
        originalPrice: p.originalPrice,
        stock: p.stock,
        overridden: overrides.has(p.id),
      })),
    });
  } catch (e) { console.error("[admin] products load failed", e); return bad("Could not load the products.", 500); }
}

// POST: { id, price, originalPrice, stock } — updates one product's price,
// original (compare-at) price and stock. Takes effect on the shop immediately.
export async function POST(req: Request) {
  if (!isAdmin()) return bad("Please sign in first.", 401);
  let body: { id?: unknown; price?: unknown; originalPrice?: unknown; stock?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }

  const id = typeof body.id === "string" ? body.id : "";
  const base = baseProducts.find((p) => p.id === id);
  if (!base) return bad("This product was not found. Please refresh the page and try again.");

  const price = Number(body.price);
  if (!Number.isFinite(price) || price < 1 || price > MAX_PRICE) {
    return bad("Please enter a price of at least ₹1.");
  }
  const cleanPrice = Math.round(price * 100) / 100;

  let originalPrice: number | null = null;
  if (body.originalPrice !== null && body.originalPrice !== undefined && body.originalPrice !== "") {
    const op = Number(body.originalPrice);
    if (!Number.isFinite(op) || op <= cleanPrice || op > MAX_PRICE) {
      return bad("The original price must be higher than the price. Leave it blank if there is no discount.");
    }
    originalPrice = Math.round(op * 100) / 100;
  }

  const stock = body.stock === "out" ? "out" : body.stock === "in" ? "in" : null;
  if (!stock) return bad("Please choose whether the candle is in stock or out of stock.");

  try {
    await setOverride(id, { price: cleanPrice, originalPrice, stock });
  } catch (e) {
    console.error("[admin] price save failed", e);
    return bad("Could not save the price. Please try again.", 500);
  }
  revalidatePath("/", "layout");
  const merged = (await getProducts()).find((p) => p.id === id);
  return json({
    ok: true,
    product: merged && {
      id: merged.id, name: displayName(merged), price: merged.price,
      originalPrice: merged.originalPrice, stock: merged.stock, overridden: true,
    },
  });
}
