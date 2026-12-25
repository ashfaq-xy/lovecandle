import "server-only";
import { unstable_cache } from "next/cache";
import { products as baseProducts, type Product } from "@/lib/products";
import { getOverrides } from "@/lib/product-overrides";

// Catalogue products with admin price/stock overrides applied. Server-only:
// client components receive this list through ProductsProvider.
// Cached with a tag: admin price/settings saves call revalidateTag, so a
// price change shows immediately and never goes stale; the 5-minute
// revalidate is only a safety net if a revalidation is ever missed.
export const CATALOGUE_CACHE_TAG = "catalogue";

async function readProducts(): Promise<Product[]> {
  const overrides = await getOverrides();
  if (!overrides.size) return baseProducts;
  return baseProducts.map((p) => {
    const o = overrides.get(p.id);
    if (!o) return p;
    return {
      ...p,
      price: o.price ?? p.price,
      originalPrice: o.originalPrice,
      fragranceNotes: o.fragranceNotes ?? p.fragranceNotes,
      scentStrength: o.scentStrength ?? p.scentStrength,
      roomSize: o.roomSize ?? p.roomSize,
      stockQty: o.stockQty,
      stock: o.stockQty === 0 ? "out" : (o.stock ?? p.stock),
    };
  });
}

export const getProducts = unstable_cache(readProducts, ["catalogue-products"], {
  tags: [CATALOGUE_CACHE_TAG],
  revalidate: 300,
});

export async function getProduct(id: string): Promise<Product | undefined> {
  return (await getProducts()).find((p) => p.id === id);
}
