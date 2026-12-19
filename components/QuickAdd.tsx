"use client";
import { useCart } from "@/lib/cart";
import { inStock, displayName, familyOf, type Product } from "@/lib/products";
import { IconCheck } from "./Icons";
import { flyToBag, flySourceFrom } from "@/lib/fly";
import { useAddedTick } from "@/lib/hooks";

export default function QuickAdd({ p }: { p: Product }) {
  const { add } = useCart();
  const { added, markAdded } = useAddedTick();
  const out = !inStock(p);
  const onAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!add(p.id, 1)) return;
    flyToBag(flySourceFrom(e.currentTarget), familyOf(p).tint);
    markAdded();
  };
  return (
    <button type="button" className={"btn btn-sm pc-add" + (added ? " added" : "")} disabled={out} onClick={onAdd} aria-label={out ? `${displayName(p)} is out of stock` : `Add ${displayName(p)} to bag`}>
      {out ? "Out of stock" : added ? <><span className="tick-pop"><IconCheck width={16} height={16} /></span> Added</> : "Add to bag"}
    </button>
  );
}
