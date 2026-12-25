import "server-only";
import { products as baseProducts, type Product } from "@/lib/products";
import { getOverrides } from "@/lib/product-overrides";

// Catalogue products with admin price/stock overrides applied. Server-only:
// client components receive this list through ProductsProvider.
export async function getProducts(): Promise<Product[]> {
  const overrides = await getOverrides();
  if (!overrides.size) return baseProducts;
  return baseProducts.map((p) => {
    const o = overrides.get(p.id);
    if (!o) return p;
    return {
      ...p,
      price: o.price ?? p.price,
      originalPrice: o.originalPrice,
      stock: o.stock ?? p.stock,
      fragranceNotes: o.fragranceNotes ?? p.fragranceNotes,
      scentStrength: o.scentStrength ?? p.scentStrength,
      roomSize: o.roomSize ?? p.roomSize,
    };
  });
}

export async function getProduct(id: string): Promise<Product | undefined> {
  return (await getProducts()).find((p) => p.id === id);
}
