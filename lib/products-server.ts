import "server-only";
import { unstable_cache } from "next/cache";
import { products as baseProducts, displayName, type Product } from "@/lib/products";
import { getOverrides } from "@/lib/product-overrides";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "@/lib/db";
import { bundleStock, type BundleItem } from "@/lib/round4-core";
import { logError } from "@/lib/log";

// Catalogue products with admin price/stock overrides applied. Server-only:
// client components receive this list through ProductsProvider.
// Cached with a tag: admin price/settings saves call revalidateTag, so a
// price change shows immediately and never goes stale; the 5-minute
// revalidate is only a safety net if a revalidation is ever missed.
export const CATALOGUE_CACHE_TAG = "catalogue";

interface BundleRow {
  id: string; name: string; description: string; price: number;
  items: BundleItem[]; active: boolean; createdAt: string;
}

// Owner-built bundles (round 4) appear in the shop priced and stocked
// from their components. None exist until the owner creates one.
async function readBundles(): Promise<BundleRow[]> {
  if (!hasDb()) {
    if (!useMemoryDb()) return [];
    const g = globalThis as unknown as { __lcBundles?: Map<string, BundleRow> };
    return [...(g.__lcBundles?.values() ?? [])].filter((b) => b.active);
  }
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT * FROM bundles WHERE active ORDER BY created_at DESC"
    );
    return rows.map((r: Record<string, unknown>) => ({
      id: String(r.id), name: String(r.name),
      description: String(r.description ?? ""), price: Number(r.price),
      items: r.items as BundleItem[], active: Boolean(r.active),
      createdAt: new Date(r.created_at as string).toISOString(),
    }));
  } catch (e) {
    logError("[products] bundle read failed", e);
    return [];
  }
}

async function readProducts(): Promise<Product[]> {
  const overrides = await getOverrides();
  const catalogue = baseProducts.map((p) => {
    const o = overrides.get(p.id);
    if (!o) return p;
    return {
      ...p,
      price: o.price ?? p.price,
      originalPrice: o.originalPrice,
      fragranceNotes: o.fragranceNotes || p.fragranceNotes,
      scentStrength: o.scentStrength || p.scentStrength,
      roomSize: o.roomSize || p.roomSize,
      stockQty: o.stockQty ?? p.stockQty ?? null,
      stock: o.stockQty === 0 ? "out" : (o.stock ?? p.stock),
    };
  });
  const bundles = await readBundles();
  if (!bundles.length) return catalogue;
  const bundleProducts: Product[] = bundles.map((b) => {
    const names = b.items.map((it) => {
      const c = catalogue.find((p) => p.id === it.id);
      return c ? `${displayName(c)} × ${it.qty}` : it.id;
    });
    const first = catalogue.find((p) => p.id === b.items[0]?.id);
    const stock = bundleStock(b.items, catalogue);
    return {
      id: b.id, name: b.name, images: first?.images ?? [],
      price: b.price, originalPrice: null,
      short: b.description || `A set of ${names.join(", ")}.`,
      detail: b.description || `This set includes ${names.join(", ")}.`,
      category: "Bundles", stock: stock.stock, stockQty: stock.stockQty,
      bestseller: false, featured: false, isNew: false, added: 0,
      shape: "Set",
    };
  });
  return [...catalogue, ...bundleProducts];
}

export const getProducts = unstable_cache(readProducts, ["catalogue-products-v2"], {
  tags: [CATALOGUE_CACHE_TAG],
  revalidate: 300,
});

export async function getProduct(id: string): Promise<Product | undefined> {
  return (await getProducts()).find((p) => p.id === id);
}
