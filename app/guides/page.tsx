import Link from "next/link";
import { GUIDES } from "@/lib/guides";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbLd } from "@/lib/seo-core";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = pageMetadata({
  title: "Candle Guides — Gifting, Fragrance and Soy Wax",
  description:
    "LOVE CANDLE guides: choosing scented candles for gifting, soy wax vs paraffin, how to pick a candle fragrance, and seasonal candle gifts for Diwali, Valentine's Day and birthdays.",
  path: "/guides",
});

export default function Guides() {
  const crumbs = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Candle guides", path: "/guides" },
  ]);
  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">Candle guides</p>
        <h1>Candle guides for gifting and fragrance</h1>
        <p className="lede">
          Plain-words guides from LOVE CANDLE — how to choose a scented candle gift, pick a
          fragrance for a room, and understand the wax your candle is made from. Every candle
          we pour is hand-poured in Delhi and delivered across India — soy wax for moulded candles, a soy and gel wax blend for jar candles.
        </p>
      </div>
      <div className="policy">
        {GUIDES.map((g) => (
          <section key={g.slug}>
            <h2>
              <Link href={`/guides/${g.slug}`}>{g.title}</Link>
            </h2>
            <p>{g.description}</p>
          </section>
        ))}
        <section>
          <h2>
            <Link href="/candle-care">Candle care guide</Link>
          </h2>
          <p>First burn, wick trimming, safe burning and storage for moulded and jar candles.</p>
        </section>
        <section>
          <h2>
            <Link href="/gifting-guide">Gifting guide by occasion and budget</Link>
          </h2>
          <p>Real candles from the live catalogue, matched to birthdays, anniversaries, weddings and housewarmings.</p>
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
    </div>
  );
}
