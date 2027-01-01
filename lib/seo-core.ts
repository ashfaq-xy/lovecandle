// Round 5 (SEO) pure helpers — no Next imports, so node:test can import
// this file directly. Everything public points at the apex domain: the
// canonical host is lovecandle.in even when a page is opened on www or a
// vercel.app deployment URL.
export const SITE_URL = "https://lovecandle.in";
export const SITE_NAME = "LOVE CANDLE";

// IndexNow ownership key. The same value is served at
// /<key>.txt (public/<key>.txt) so Bing/Yandex can verify the ping.
export const INDEXNOW_KEY = "6167d46104b148f7bc75a96374dccfdb";
export const INDEXNOW_KEY_LOCATION = `${SITE_URL}/${INDEXNOW_KEY}.txt`;

// Date the round-5 SEO content last changed. Sitemap lastmod values come
// from here (and per-page entries below) instead of "today" on every
// request, which search engines learn to ignore.
export const SEO_LAST_MODIFIED = "2026-12-25";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

type SlugProduct = { id: string; name: string };

/** Descriptive product slug from the product name only (no fragrance words
 *  are added): "Jar Candle" -> "jar-candle", "Daisy" -> "daisy-candle". */
export function productSlug(p: SlugProduct): string {
  const base = slugify(p.name.replace(/\s*\(placeholder\)\s*$/i, ""));
  if (!base) return slugify(p.id);
  return base.endsWith("candle") ? base : `${base}-candle`;
}

export function productPath(p: SlugProduct): string {
  return `/shop/${productSlug(p)}`;
}

export function productUrl(p: SlugProduct): string {
  return `${SITE_URL}${productPath(p)}`;
}

/** Resolve a /shop/<param> segment to a product by slug first, then by the
 *  legacy code (LC-009). Returns the product plus whether the visitor used
 *  the old code URL and must be 301-redirected to the slug. */
export function resolveProductParam<T extends SlugProduct>(
  list: T[],
  param: string,
): { product: T; legacy: boolean } | null {
  const wanted = decodeURIComponent(param).trim();
  const bySlug = list.find((p) => productSlug(p) === wanted.toLowerCase());
  if (bySlug) return { product: bySlug, legacy: false };
  const byId = list.find((p) => p.id.toLowerCase() === wanted.toLowerCase());
  if (byId) return { product: byId, legacy: true };
  return null;
}

/** Legacy code -> slug map for the middleware 301s. Kept in sync with
 *  data/products.json by tests/round5.test.mjs. */
export const LEGACY_PRODUCT_SLUGS: Record<string, string> = {
  "LC-001": "christmas-tree-candle",
  "LC-002": "peony-candle",
  "LC-003": "snow-flake-candle",
  "LC-004": "daisy-candle",
  "LC-005": "mini-rose-candle",
  "LC-006": "wide-christmas-candle",
  "LC-007": "wide-flower-candle",
  "LC-008": "mini-jar-candle",
  "LC-009": "red-heart-jar-candle",
  "LC-010": "pink-heart-jar-candle",
};

export type PublicPage = {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly";
  lastModified: string;
};

/** Every indexable page. Checkout, order-status, reward, wishlist,
 *  thank-you and admin are noindex and deliberately absent here. */
export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", priority: 1, changeFrequency: "weekly", lastModified: SEO_LAST_MODIFIED },
  { path: "/shop", priority: 0.9, changeFrequency: "weekly", lastModified: SEO_LAST_MODIFIED },
  { path: "/collections", priority: 0.8, changeFrequency: "weekly", lastModified: SEO_LAST_MODIFIED },
  { path: "/gifting", priority: 0.8, changeFrequency: "weekly", lastModified: SEO_LAST_MODIFIED },
  { path: "/guides", priority: 0.8, changeFrequency: "weekly", lastModified: SEO_LAST_MODIFIED },
  { path: "/guides/scented-candles-for-gifting", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/guides/soy-wax-vs-paraffin-candles", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/guides/how-to-choose-candle-fragrance", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/guides/seasonal-candle-gift-guide", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/gifting-guide", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/candle-care", priority: 0.7, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/our-story", priority: 0.6, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/faq", priority: 0.6, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/contact", priority: 0.5, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/shipping", priority: 0.5, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/refunds", priority: 0.4, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/privacy", priority: 0.3, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/terms", priority: 0.3, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/accessibility", priority: 0.3, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
  { path: "/site-map", priority: 0.3, changeFrequency: "monthly", lastModified: SEO_LAST_MODIFIED },
];

export const NOINDEX_PATHS = ["/checkout", "/order-status", "/reward", "/wishlist", "/thank-you", "/admin"];

export type SitemapProduct = SlugProduct & { images?: string[] };

export function sitemapEntries(products: SitemapProduct[]) {
  const pages = PUBLIC_PAGES.map((p) => ({
    url: SITE_URL + (p.path === "/" ? "" : p.path),
    lastModified: p.lastModified,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
  const seen = new Set<string>();
  const items = products
    .filter((p) => {
      const slug = productSlug(p);
      if (seen.has(slug)) return false;
      seen.add(slug);
      return true;
    })
    .map((p) => ({
      url: productUrl(p),
      lastModified: SEO_LAST_MODIFIED,
      changeFrequency: "weekly" as const,
      priority: 0.7,
      ...(p.images?.length
        ? { images: p.images.map((u) => (u.startsWith("http") ? u : `${SITE_URL}${u.startsWith("/") ? "" : "/"}${u}`)) }
        : {}),
    }));
  return [...pages, ...items];
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: SITE_URL + (item.path === "/" ? "" : item.path),
    })),
  };
}

export function faqLd(faqs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

/** IndexNow payload for a batch of URLs (Bing/Yandex shared protocol). */
export function indexNowPayload(urls: string[]) {
  return {
    host: "lovecandle.in",
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList: [...new Set(urls)].filter((u) => u.startsWith(`${SITE_URL}/`) || u === SITE_URL),
  };
}
