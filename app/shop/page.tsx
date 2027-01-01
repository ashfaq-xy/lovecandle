import { Suspense } from "react";
import ShopClient from "@/components/ShopClient";
import { Grid } from "@/components/ProductCard";
import { displayName } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import "@/styles/product.css";
import "@/styles/archive.css";
import "@/styles/loyalty.css";
import ManualCodeEntry from "@/components/ManualCodeEntry";
import Link from "next/link";
import { SITE_URL, productUrl } from "@/lib/seo-core";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Shop Scented Soy Wax Candles",
  description: "Shop every LOVE CANDLE scented candle: hand-poured soy wax candles filed by scent family — floral, sweet and gourmand, fresh and clean, woody and warm, romantic. GST-inclusive prices, delivered across India.",
  path: "/shop",
});

export default async function Shop() {
  const products = await getProducts();
  const base = SITE_URL;
  const ld = {
    "@context": "https://schema.org", "@type": "ItemList", name: "LOVE CANDLE scented soy wax candles",
    itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: displayName(p), url: productUrl(p) })),
  };
  return (
    <>
      {/* The fallback below is what search engines and no-JS visitors get; the archive replaces it once the page loads. */}
      <Suspense fallback={<div className="wrap fade" style={{ paddingTop: 36 }}><h1 style={{ fontSize: "clamp(2.1rem,3.6vw,3rem)", marginBottom: 24 }}>Shop scented soy wax candles</h1><Grid list={products} /></div>}>
        <ShopClient />
      </Suspense>
      <section className="wrap policy" aria-labelledby="shop-about-h">
        <h2 id="shop-about-h">Hand-poured soy wax candles, made in India</h2>
        <p>Every candle in the archive is hand-poured in Delhi — moulded candles in soy wax, jar candles in a soy and gel wax blend — and delivered across India, filed by scent family so you can shop by mood — floral, fresh and clean, woody and warm, sweet and gourmand, or romantic. Prices include GST and delivery is shown before you pay.</p>
        <p>Choosing a gift? Start with our <Link href="/guides/scented-candles-for-gifting">scented candles for gifting guide</Link> or the <Link href="/gifting-guide">gifting guide by occasion and budget</Link>. New to fragrance families? Read <Link href="/guides/how-to-choose-candle-fragrance">how to choose a candle fragrance</Link>, and see <Link href="/guides/soy-wax-vs-paraffin-candles">soy wax vs paraffin</Link> for why we pour soy and soy-gel blends.</p>
      </section>
      <div className="wrap"><ManualCodeEntry /></div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}
