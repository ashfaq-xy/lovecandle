import Link from "next/link";
import ProductArt from "./ProductArt";
import QuickAdd from "./QuickAdd";
import WishlistButton from "./WishlistButton";
import { discountPct, displayName, familyLabel, familyOf, hasDiscount, inStock, money, type Product } from "@/lib/products";
import { LOW_STOCK_THRESHOLD } from "@/lib/round3-core";
import { productPath } from "@/lib/seo-core";

export default function ProductCard({ p, i = 0, priority = false }: { p: Product; i?: number; priority?: boolean }) {
  const f = familyOf(p);
  return (
    <article className="pc rv-i" style={{ ["--i" as any]: i, ["--t" as any]: f.tint, ["--dp" as any]: f.deep }}>
      <div className="pc-media">
        <Link href={productPath(p)} className="pc-img" aria-label={`${displayName(p)}, ${familyLabel(p)}`}>
          <ProductArt p={p} priority={priority} fit="cover" sizes="(max-width:600px) 46vw, (max-width:1000px) 30vw, 300px" />
          {p.images.length > 1 && (
            <span className="pc-hover" aria-hidden="true">
              <ProductArt p={p} imageIndex={p.id === "LC-008" ? 1 : Math.min(4, p.images.length - 1)} fit="cover" sizes="(max-width:600px) 46vw, (max-width:1000px) 30vw, 300px" />
            </span>
          )}
        </Link>
        <div className="pc-tags">{p.isNew && <span>New</span>}{p.bestseller && <span>Bestseller</span>}{!inStock(p) ? <span className="oos">Out of stock</span> : p.stockQty != null && p.stockQty > 0 && p.stockQty <= LOW_STOCK_THRESHOLD ? <span>Only {p.stockQty} left</span> : null}</div>
        <WishlistButton id={p.id} name={displayName(p)} className="pc-wl" />
      </div>
      <div className="pc-b">
        <h2><Link href={productPath(p)}>{displayName(p)}</Link></h2>
        <p className="pc-f" style={{ color: f.deep }}>{familyLabel(p)}</p>
        <p className="pc-p"><strong className={p.price == null ? "muted" : ""}>{money(p.price)}</strong>{hasDiscount(p) && <><s>{money(p.originalPrice)}</s><em>{discountPct(p)}% off</em></>}</p>
      </div>
      <QuickAdd p={p} />
    </article>
  );
}

export function Grid({ list, empty }: { list: Product[]; empty?: React.ReactNode }) {
  if (!list.length) return <>{empty ?? <p className="pc-empty">No candles match. Try another search or scent family.</p>}</>;
  return <div className="pgrid">{list.map((p, i) => <ProductCard key={p.id} p={p} i={i % 8} priority={i < 4} />)}</div>;
}
