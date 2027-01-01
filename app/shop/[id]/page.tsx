import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { findProduct, relatedIn, money, displayName, familyOf, familyLabel, blurb, longText, specs, inStock, hasDiscount, discountPct, isPlaceholder } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import { getStoreSettings } from "@/lib/orders";
import { approvedReviews } from "@/lib/reviews";
import { deliveryEstimate, stockLabel } from "@/lib/round3-core";
import ReviewsSection, { ProductViewTracker } from "@/components/ReviewsSection";
import { getLegalSettings } from "@/lib/legal-settings";
import CrossSell from "@/components/CrossSell";
import ProductGallery from "@/components/ProductGallery";
import AddToBag from "@/components/AddToBag";
import NotifyMe from "@/components/NotifyMe";
import StickyOrderBar from "@/components/StickyOrderBar";
import NotesLadder from "@/components/NotesLadder";
import { Grid } from "@/components/ProductCard";
import Reveal from "@/components/Reveal";
import { careTips, showPlaceholders } from "@/data/content";
import { wa } from "@/data/config";
import { SITE_URL, breadcrumbLd, productPath, productUrl, resolveProductParam } from "@/lib/seo-core";
import { pageMetadata } from "@/lib/seo";
import "@/styles/product.css";

// Rendered per request so admin price changes show immediately.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const catalogue = await getProducts();
  const found = resolveProductParam(catalogue, (await params).id);
  if (!found) return { title: "Candle not found", robots: { index: false, follow: false } };
  const p = found.product;
  const soy = /soy/i.test(p.wax || "");
  const title = `${displayName(p)} — ${soy ? "Hand-Poured Soy Wax Candle" : "Scented Candle"}`;
  const description = `${blurb(p)}${soy ? " Hand-poured soy wax, made in Delhi and delivered across India." : " Delivered across India."} Price includes GST.`.slice(0, 300);
  return pageMetadata({ title, description, path: productPath(p), image: p.images?.[0] });
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const catalogue = await getProducts();
  const found = resolveProductParam(catalogue, id);
  if (!found) notFound();
  // Legacy code URL for a product outside the middleware map (e.g. a bundle).
  if (found.legacy) permanentRedirect(productPath(found.product));
  const p = found.product;
  const [store, legal, reviewData] = await Promise.all([getStoreSettings(), getLegalSettings(), approvedReviews(p.id)]);
  const delivery = store.delivery;
  const estimate = deliveryEstimate(store.windows);
  const deliveryConfigured = delivery.configured;
  const deliveryLine = !deliveryConfigured
    ? "Delivery charges are confirmed with you on WhatsApp before dispatch."
    : delivery.flatFee > 0
      ? `Delivery is ${money(delivery.flatFee)}${delivery.freeAbove > 0 ? `, free on orders of ${money(delivery.freeAbove)} or more` : ""}, shown at checkout before you pay.`
      : delivery.freeAbove > 0
        ? `Delivery is free on orders of ${money(delivery.freeAbove)} or more, shown at checkout before you pay.`
        : "Delivery is free, shown at checkout before you pay.";
  const f = familyOf(p);
  const sp = specs(p);
  const txt = longText(p);
  const rel = relatedIn(catalogue, p, 4);
  const base = SITE_URL;
  const abs = (u: string) => (u.startsWith("http") ? u : `${base}${u.startsWith("/") ? "" : "/"}${u}`);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: displayName(p), sku: p.id, category: p.category, description: blurb(p),
    url: productUrl(p),
    ...(p.images?.length ? { image: p.images.map(abs) } : {}),
    brand: { "@type": "Brand", name: "LOVE CANDLE" },
    ...(reviewData.count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviewData.average, reviewCount: reviewData.count } } : {}),
    ...(p.price != null ? { offers: { "@type": "Offer", url: productUrl(p), priceCurrency: "INR", price: p.price, availability: inStock(p) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" } } : {}),
  };
  const crumbs = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Shop scented candles", path: "/shop" },
    { name: p.category, path: `/shop?cat=${encodeURIComponent(p.category)}` },
    { name: displayName(p), path: productPath(p) },
  ]);
  return (
    <div className="pp" style={{ ["--t" as any]: f.tint, ["--dp" as any]: f.deep }}>
      <div className="wrap pp-in fade">
        <nav className="pp-crumb" aria-label="Breadcrumb">
          <Link href="/shop">The Scent Archive</Link><span aria-hidden="true">/</span>
          <Link href={`/shop?cat=${encodeURIComponent(p.category)}`}>{p.category}</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{displayName(p)}</span>
        </nav>
        <div className="pp-grid">
          <div className="pp-left">
            <ProductGallery p={p} />
            <aside className="pp-left-note" aria-label="Candle care">
              <h2>Burn it well</h2>
              <p>Trim the wick to about 5 mm before lighting, and let the wax melt to the edges on the first burn.</p>
              <ul>
                <li>Hand-poured in Delhi</li>
                <li>Secure online payment</li>
                <li>Dispatched in {store.windows.dispatchMin}–{store.windows.dispatchMax} working days</li>
              </ul>
            </aside>
          </div>
          <div className="pp-info">
            <p className="pp-fam"><span style={{ color: f.deep }}>{familyLabel(p)}</span>{isPlaceholder(p) && <em className="cap-tag">Sample entry</em>}</p>
            <h1>{displayName(p)}</h1>
            <p className="pp-price">
              <strong className={p.price == null ? "muted" : ""}>{money(p.price)}</strong>
              {hasDiscount(p) && <><s>{money(p.originalPrice)}</s><em className="badge">{discountPct(p)}% off</em></>}
              <em className={"stock " + (inStock(p) ? "in" : "out")}>{stockLabel(p.stock, p.stockQty)}</em>
              {p.isNew && <em className="badge">New</em>}{p.bestseller && <em className="badge">Bestseller</em>}
            </p>
            {(txt || blurb(p)).split(/\n\s*\n/).map((para, i) => (
              <p key={i} className="pp-desc">{para}</p>
            ))}
            {(p.fragranceNotes || p.scentStrength || p.roomSize) && (
              <dl className="specs">
                {p.fragranceNotes && <div><dt>Fragrance</dt><dd>{p.fragranceNotes}</dd></div>}
                {p.scentStrength && <div><dt>Scent strength</dt><dd>{p.scentStrength}</dd></div>}
                {p.roomSize && <div><dt>Best for</dt><dd>{p.roomSize}</dd></div>}
              </dl>
            )}
            <NotesLadder p={p} tone={f.deep} />
            {(sp.length > 0 || legal.countryOfOrigin) && (
              <dl className="specs">
                {sp.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                {legal.countryOfOrigin && <div><dt>Country of origin</dt><dd>{legal.countryOfOrigin}</dd></div>}
              </dl>
            )}
            {inStock(p) ? <AddToBag p={p} /> : <NotifyMe productId={p.id} productName={displayName(p)} />}
            <a className="pp-wa btn" href={wa(`Hi LOVE CANDLE! I would like to order the ${displayName(p)} (${money(p.price)}). Please help me place my order.`)} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>
            <ul className="pp-trust" aria-label="Buying with confidence">
              <li>Secure online payment</li>
              <li>Dispatched in {store.windows.dispatchMin}–{store.windows.dispatchMax} working days</li>
              <li>Unused candle returnable within 24 hours of delivery</li>
            </ul>
            <p className="pp-order">Price includes GST. {deliveryLine} Dispatched in {store.windows.dispatchMin}–{store.windows.dispatchMax} working days; delivery takes a further {store.windows.transitMin}–{store.windows.transitMax} working days ({estimate.label} in total — order today for delivery around {estimate.dateLabel}). <Link href="/shipping">Shipping details</Link></p>
            <p className="pp-order">A {p.shape ? p.shape.toLowerCase() : "hand-poured"} candle from our {p.category} family — made for gifting and quiet evenings alike. New to candle care? Read our <Link href="/candle-care">candle care guide</Link>, see <Link href="/guides/how-to-choose-candle-fragrance">how to choose a candle fragrance</Link>, or browse the <Link href="/guides/scented-candles-for-gifting">scented candles for gifting guide</Link>.</p>
            <p className="pp-order">Prefer a different scent in this candle? Scent customisation is available for an extra charge depending on size — <a href={wa(`Hi LOVE CANDLE! I would like the ${displayName(p)} in a custom scent. Please share the options and price.`)} target="_blank" rel="noopener noreferrer">ask us on WhatsApp</a> before ordering.</p>
            <p className="pp-order">Arrives damaged? Send us a photo on WhatsApp within 48 hours of delivery and we will replace it or refund you. <Link href="/refunds">Refunds &amp; returns</Link></p>
            <p className="pp-order">Bought this candle? <a href="#reviews-h">Write a review below</a> with your order number, or <a href={wa(`Hi LOVE CANDLE! I bought the ${displayName(p)} and I'd like to share my experience.`)} target="_blank" rel="noopener noreferrer">share your experience on WhatsApp</a> — we read every message.</p>
            {isPlaceholder(p) && showPlaceholders && <p className="note">This is a sample entry. Add the real name, photographs, price and scent details in <code>data/products.json</code> and this page updates itself.</p>}
          </div>
        </div>
      </div>

      <ProductViewTracker id={p.id} name={displayName(p)} category={p.category} price={p.price} />
      <ReviewsSection productId={p.id} productName={displayName(p)}
        reviews={reviewData.reviews} count={reviewData.count} average={reviewData.average} />
      <section className="pp-care" aria-labelledby="care-h">
        <Reveal className="wrap pp-care-in">
          <h2 id="care-h" className="rv-i">Burning your candle well</h2>
          <ol>{careTips.map((t, i) => <li key={i} className="rv-i" style={{ ["--i" as any]: i + 1 }}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><p>{t}</p></li>)}</ol>
        </Reveal>
      </section>

      <section className="wrap pp-rel" aria-labelledby="set-h">
        <div className="pp-rel-h"><h2 id="set-h">Complete the set</h2></div>
        <CrossSell anchorId={p.id} />
      </section>
      <section className="wrap pp-rel" aria-labelledby="rel-h">
        <div className="pp-rel-h"><h2 id="rel-h">More scents to explore</h2><Link href="/shop" className="btn btn-sm">Back to the archive</Link></div>
        <Reveal><Grid list={rel} /></Reveal>
      </section>
      <StickyOrderBar p={p} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
    </div>
  );
}
