import Link from "next/link";
import { products, displayName, categories } from "@/lib/products";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";
import { productPath } from "@/lib/seo-core";

export const metadata = pageMetadata({
  title: "Site Map — Candles, Guides and Policies",
  description: "Every page on lovecandle.in in one place: scented soy wax candles, collections, gifting and candle care guides, and store policies.",
  path: "/site-map",
});

const groups: Array<{ h: string; links: Array<[string, string]> }> = [
  {
    h: "Shop",
    links: [
      ["/shop", "The Scent Archive — all candles"],
      ["/collections", "Collections"],
      ["/gifting", "Gifting"],
      ["/wishlist", "Wishlist"],
      ["/order-status", "Track your order"],
    ],
  },
  {
    h: "Guides",
    links: [
      ["/guides", "Candle guides"],
      ["/guides/scented-candles-for-gifting", "Scented candles for gifting"],
      ["/guides/soy-wax-vs-paraffin-candles", "Soy wax vs paraffin candles"],
      ["/guides/how-to-choose-candle-fragrance", "How to choose a candle fragrance"],
      ["/guides/seasonal-candle-gift-guide", "Seasonal candle gift guide"],
      ["/candle-care", "Candle care guide"],
      ["/gifting-guide", "Gifting guide"],
      ["/our-story", "Our Story"],
    ],
  },
  {
    h: "Help and policies",
    links: [
      ["/faq", "FAQ"],
      ["/shipping", "Shipping & Delivery"],
      ["/refunds", "Refunds & Returns"],
      ["/privacy", "Privacy Policy"],
      ["/terms", "Terms & Conditions"],
      ["/accessibility", "Accessibility"],
      ["/contact", "Contact"],
    ],
  },
];

export default function Page() {
  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">Site map</p>
        <h1>Every page, one list.</h1>
        <p className="lede">Looking for something specific? Start here.</p>
      </div>
      <div className="policy">
        {groups.map((g) => (
          <section key={g.h}>
            <h2>{g.h}</h2>
            <ul>
              {g.links.map(([href, label]) => (
                <li key={href}><Link href={href}>{label}</Link></li>
              ))}
            </ul>
          </section>
        ))}
        <section>
          <h2>Candle families</h2>
          <ul>
            {categories.map((c) => (
              <li key={c}><Link href={`/shop?cat=${encodeURIComponent(c)}`}>{c}</Link></li>
            ))}
          </ul>
        </section>
        <section>
          <h2>All candles</h2>
          <ul>
            {products.map((p) => (
              <li key={p.id}><Link href={productPath(p)}>{displayName(p)}</Link></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
