"use client";
import Link from "next/link";
import { useWishlist } from "@/lib/wishlist";
import { displayName, money, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { Grid } from "./ProductCard";
import CandleArt from "./CandleArt";
import { productUrl } from "@/lib/seo-core";

export default function WishlistView() {
  const { find: findProduct } = useProducts();
  const { ids } = useWishlist();
  const list = ids.map(findProduct).filter((p): p is Product => !!p);
  if (!list.length) return (
    <div className="wl-empty">
      <div className="pa"><CandleArt /></div>
      <p className="shop-empty-t">Nothing saved yet.</p>
      <p>Tap the heart on any candle to keep it here for later.</p>
      <Link href="/shop" className="btn btn-primary">Explore the archive</Link>
    </div>
  );
  const shareText =
    `Hi! I saved these candles on LOVE CANDLE:\n` +
    list.map((p) => `• ${displayName(p)}${p.price != null ? ` – ${money(p.price)}` : ""} ${productUrl(p)}`).join("\n");
  return (
    <>
      <div className="wl-actions">
        <a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank" rel="noopener noreferrer">
          Share wishlist on WhatsApp
        </a>
      </div>
      <Grid list={list} />
    </>
  );
}
