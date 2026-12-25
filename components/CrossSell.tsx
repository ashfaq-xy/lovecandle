"use client";
import { useProducts } from "@/lib/products-context";
import { useCart } from "@/lib/cart";
import { crossSell } from "@/lib/round2-core";
import { Grid } from "./ProductCard";

// "Complete the set": price-aware suggestions from the existing
// catalogue. Each candle keeps its own price — no bundle price is
// invented. On a product page the anchor is that candle; in the bag the
// anchor is the most valuable candle already in it.
export default function CrossSell({ anchorId, inBag = false }: { anchorId?: string; inBag?: boolean }) {
  const { products, find } = useProducts();
  const { items, setOpen } = useCart();
  const bagIds = items.map((i) => i.id);
  const anchor = anchorId
    ? find(anchorId)
    : items
        .map((i) => find(i.id))
        .filter((p) => p && p.price != null)
        .sort((a, b) => (b!.price as number) - (a!.price as number))[0];
  const picks = crossSell(products, {
    excludeIds: [...bagIds, ...(anchorId ? [anchorId] : [])],
    anchorPrice: anchor?.price ?? null,
    anchorCategory: anchor?.category,
    n: inBag ? 2 : 3,
  });
  if (!picks.length) return null;
  return (
    <div className={inBag ? "cross-sell cross-sell-bag" : "cross-sell"} onClick={inBag ? (e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); } : undefined}>
      {inBag && <p className="cross-sell-t">Complete the set</p>}
      <Grid list={picks} />
    </div>
  );
}
