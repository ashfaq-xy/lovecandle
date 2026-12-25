import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GUIDES, guideBySlug } from "@/lib/guides";
import { getProducts } from "@/lib/products-server";
import { Grid } from "@/components/ProductCard";
import { pageMetadata } from "@/lib/seo";
import { SITE_URL, breadcrumbLd, faqLd } from "@/lib/seo-core";
import "@/styles/product.css";
import "@/styles/home.css";

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const guide = guideBySlug((await params).slug);
  if (!guide) return { title: "Guide not found", robots: { index: false, follow: false } };
  return pageMetadata({
    title: guide.title,
    description: guide.description,
    path: `/guides/${guide.slug}`,
    type: "article",
  });
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  const catalogue = await getProducts();
  const picks = guide.pickIds
    .map((id) => catalogue.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const others = GUIDES.filter((g) => g.slug !== guide.slug);
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    inLanguage: "en-IN",
    author: { "@type": "Organization", name: "LOVE CANDLE", url: SITE_URL },
    publisher: { "@type": "Organization", name: "LOVE CANDLE", url: SITE_URL, logo: `${SITE_URL}/logo.jpg` },
    mainEntityOfPage: `${SITE_URL}/guides/${guide.slug}`,
  };
  const crumbs = breadcrumbLd([
    { name: "Home", path: "/" },
    { name: "Candle guides", path: "/guides" },
    { name: guide.eyebrow, path: `/guides/${guide.slug}` },
  ]);
  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">{guide.eyebrow}</p>
        <h1>{guide.h1}</h1>
        <p className="lede">{guide.lede}</p>
      </div>
      <div className="policy">
        {guide.sections.map((section) => (
          <section key={section.h}>
            <h2>{section.h}</h2>
            {section.body.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </section>
        ))}
        <section>
          <h2>Frequently asked questions</h2>
          {guide.faqs.map((f) => (
            <div key={f.q}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </section>
      </div>
      {picks.length > 0 && (
        <section aria-labelledby="guide-picks-h" style={{ marginTop: 40 }}>
          <h2 id="guide-picks-h">Candles from this guide</h2>
          <Grid list={picks} />
          <p>
            <Link href="/shop">Shop all scented soy wax candles</Link> or browse{" "}
            <Link href="/collections">candle collections by scent family</Link>.
          </p>
        </section>
      )}
      <div className="policy" style={{ marginTop: 32 }}>
        <section>
          <h2>More candle guides</h2>
          <ul>
            {others.map((g) => (
              <li key={g.slug}>
                <Link href={`/guides/${g.slug}`}>{g.title}</Link>
              </li>
            ))}
            <li>
              <Link href="/candle-care">Candle care guide</Link>
            </li>
            <li>
              <Link href="/gifting-guide">Gifting guide by occasion and budget</Link>
            </li>
          </ul>
        </section>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd(guide.faqs)).replace(/</g, "\\u003c") }} />
    </div>
  );
}
