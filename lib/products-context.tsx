"use client";
import { createContext, useContext, useMemo, ReactNode } from "react";
import { products as baseProducts, type Product } from "@/lib/products";

// Carries the server-merged catalogue (JSON + admin price overrides) to
// client components so the bag, wishlist and shop always show live prices.
type Ctx = { products: Product[]; find: (id: string) => Product | undefined };
const ProductsCtx = createContext<Ctx | null>(null);

export function ProductsProvider({ products, children }: { products: Product[]; children: ReactNode }) {
  const value = useMemo<Ctx>(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return { products, find: (id) => byId.get(id) };
  }, [products]);
  return <ProductsCtx.Provider value={value}>{children}</ProductsCtx.Provider>;
}

export function useProducts(): Ctx {
  const c = useContext(ProductsCtx);
  if (c) return c;
  // Fallback (should not happen — the root layout always provides it).
  const byId = new Map(baseProducts.map((p) => [p.id, p]));
  return { products: baseProducts, find: (id) => byId.get(id) };
}
