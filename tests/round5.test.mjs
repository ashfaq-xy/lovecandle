// Round-5 (SEO) unit tests (25 Dec 2026). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  INDEXNOW_KEY, LEGACY_PRODUCT_SLUGS, NOINDEX_PATHS, PUBLIC_PAGES, SITE_URL,
  breadcrumbLd, faqLd, indexNowPayload, productPath, productSlug, productUrl,
  resolveProductParam, sitemapEntries, slugify,
} from "../lib/seo-core.ts";
import { GUIDES } from "../lib/guides.ts";

const products = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));

test("product slugs are descriptive, unique and match the legacy 301 map", () => {
  const slugs = products.map(productSlug);
  assert.equal(new Set(slugs).size, products.length);
  for (const p of products) {
    assert.equal(LEGACY_PRODUCT_SLUGS[p.id], productSlug(p), `${p.id} slug drifted from middleware map`);
    assert.match(productSlug(p), /^[a-z0-9-]+$/);
    assert.ok(productSlug(p).endsWith("candle"));
  }
  assert.equal(productSlug({ id: "LC-009", name: "Jar Candle" }), "jar-candle");
  assert.equal(productPath(products.find((p) => p.id === "LC-009")), "/shop/red-heart-jar-candle");
  assert.equal(slugify("  Peony & Rose! "), "peony-rose");
});

test("legacy code URLs resolve for redirect, slugs resolve directly", () => {
  const legacy = resolveProductParam(products, "LC-009");
  assert.equal(legacy.product.id, "LC-009");
  assert.equal(legacy.legacy, true);
  const slug = resolveProductParam(products, "red-heart-jar-candle");
  assert.equal(slug.product.id, "LC-009");
  assert.equal(slug.legacy, false);
  assert.equal(resolveProductParam(products, "no-such-candle"), null);
});

test("sitemap has lastmod everywhere, apex URLs, guides and products, no private pages", () => {
  const entries = sitemapEntries(products);
  assert.equal(entries.length, PUBLIC_PAGES.length + products.length);
  for (const e of entries) {
    assert.ok(e.url.startsWith(SITE_URL), e.url);
    assert.match(e.lastModified, /^\d{4}-\d{2}-\d{2}$/);
    for (const priv of NOINDEX_PATHS) assert.ok(!e.url.includes(priv), `${e.url} leaks ${priv}`);
    assert.ok(!/\/shop\/LC-/.test(e.url), `legacy code URL in sitemap: ${e.url}`);
  }
  const urls = entries.map((e) => e.url);
  for (const g of GUIDES) assert.ok(urls.includes(`${SITE_URL}/guides/${g.slug}`), g.slug);
  assert.ok(urls.includes(`${SITE_URL}/shop/red-heart-jar-candle`));
  assert.ok(urls.includes(`${SITE_URL}/shop/pink-heart-jar-candle`));
  assert.equal(new Set(urls).size, urls.length);
});

test("guides are complete, unique and internally linked to real products", () => {
  assert.equal(GUIDES.length, 4);
  assert.equal(new Set(GUIDES.map((g) => g.slug)).size, 4);
  assert.equal(new Set(GUIDES.map((g) => g.title)).size, 4);
  for (const g of GUIDES) {
    assert.ok(g.description.length >= 80 && g.description.length <= 320, g.slug);
    assert.ok(g.sections.length >= 3, g.slug);
    assert.ok(g.faqs.length >= 3, g.slug);
    for (const id of g.pickIds) assert.ok(products.some((p) => p.id === id), `${g.slug} pick ${id}`);
    const text = JSON.stringify(g);
    assert.ok(!/₹\d/.test(text), `${g.slug} hard-codes a price`);
  }
});

test("structured data helpers produce valid schema shapes", () => {
  const crumbs = breadcrumbLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }]);
  assert.equal(crumbs["@type"], "BreadcrumbList");
  assert.equal(crumbs.itemListElement[1].item, `${SITE_URL}/guides`);
  const faq = faqLd([{ q: "Q?", a: "A." }]);
  assert.equal(faq.mainEntity[0].acceptedAnswer.text, "A.");
  JSON.parse(JSON.stringify([crumbs, faq]));
});

test("IndexNow key file exists and payload only carries apex URLs", () => {
  const keyFile = new URL(`../public/${INDEXNOW_KEY}.txt`, import.meta.url);
  assert.ok(existsSync(keyFile));
  assert.equal(readFileSync(keyFile, "utf8").trim(), INDEXNOW_KEY);
  const payload = indexNowPayload([SITE_URL, `${SITE_URL}/shop`, "https://www.lovecandle.in/shop", "https://evil.example/x"]);
  assert.deepEqual(payload.urlList, [SITE_URL, `${SITE_URL}/shop`]);
  assert.equal(payload.keyLocation, `${SITE_URL}/${INDEXNOW_KEY}.txt`);
});

test("middleware carries www and legacy 301 redirects", () => {
  const mw = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");
  assert.match(mw, /startsWith\("www\."\)/);
  assert.match(mw, /NextResponse\.redirect\(url, 301\)/);
  for (const [code, slug] of Object.entries(LEGACY_PRODUCT_SLUGS)) {
    assert.ok(mw.includes(`"${code.toLowerCase()}": "${slug}"`), `${code} missing in middleware`);
  }
});

test("public metadata is keyword-rich and unique across key pages", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  assert.match(read("app/page.tsx"), /Scented Soy Wax Candles in India/);
  assert.match(read("app/shop/page.tsx"), /Shop Scented Soy Wax Candles/);
  assert.match(read("app/layout.tsx"), /SearchAction/);
  assert.match(read("app/layout.tsx"), /"@type": "WebSite"/);
  assert.match(read("app/robots.ts"), /\/order-status/);
  assert.match(read("app/order-status/page.tsx"), /index: false/);
  assert.match(read("app/wishlist/page.tsx"), /index: false/);
  assert.equal(productUrl({ id: "LC-001", name: "Christmas Tree" }), `${SITE_URL}/shop/christmas-tree-candle`);
});
