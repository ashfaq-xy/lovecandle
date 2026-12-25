import { revalidatePath, revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { products as baseProducts, displayName } from "@/lib/products";
import { CATALOGUE_CACHE_TAG, getProducts } from "@/lib/products-server";
import { getOverrides, setOverride } from "@/lib/product-overrides";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

const MAX_PRICE = 100000;

// GET: merged catalogue (JSON + overrides) for the Prices section.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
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
        fragranceNotes: p.fragranceNotes ?? "",
        scentStrength: p.scentStrength ?? "",
        roomSize: p.roomSize ?? "",
        stockQty: p.stockQty ?? null,
        overridden: overrides.has(p.id),
      })),
    });
  } catch (e) { logError("[admin] products load failed", e); return bad("Could not load the products.", 500); }
}

// POST: { id, price, originalPrice, stock } — updates one product's price,
// original (compare-at) price and stock. Takes effect on the shop immediately.
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { id?: unknown; price?: unknown; originalPrice?: unknown; stock?: unknown; fragranceNotes?: unknown; scentStrength?: unknown; roomSize?: unknown; stockQty?: unknown };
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

  let stockQty: number | null = null;
  if (body.stockQty !== null && body.stockQty !== undefined && body.stockQty !== "") {
    const n = Number(body.stockQty);
    if (!Number.isInteger(n) || n < 0 || n > 100000) {
      return bad("Stock count must be a whole number of 0 or more. Leave it blank to not track a count.");
    }
    stockQty = n;
  }
  const cleanText = (v: unknown, max: number) =>
    typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : null;
  try {
    await setOverride(id, {
      price: cleanPrice, originalPrice, stock,
      fragranceNotes: cleanText(body.fragranceNotes, 200),
      scentStrength: cleanText(body.scentStrength, 40),
      roomSize: cleanText(body.roomSize, 60),
      stockQty,
    });
  } catch (e) {
    logError("[admin] price save failed", e);
    return bad("Could not save the price. Please try again.", 500);
  }
  revalidateTag(CATALOGUE_CACHE_TAG);
  revalidatePath("/", "layout");
  const merged = (await getProducts()).find((p) => p.id === id);
  return json({
    ok: true,
    product: merged && {
      id: merged.id, name: displayName(merged), price: merged.price,
      originalPrice: merged.originalPrice, stock: merged.stock,
      fragranceNotes: merged.fragranceNotes ?? "",
      scentStrength: merged.scentStrength ?? "",
      roomSize: merged.roomSize ?? "",
      stockQty: merged.stockQty ?? null,
      overridden: true,
    },
  });
}
