import type { MetadataRoute } from "next";
import { products } from "@/lib/products";
const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://lovecandle.in").replace(/\/$/, "");
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/shop", "/collections", "/gifting", "/gifting-guide", "/candle-care", "/our-story", "/contact", "/faq", "/shipping", "/refunds", "/privacy", "/terms", "/accessibility", "/site-map"].map(p => ({ url: base + p, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.8 }));
  // Image sitemap entries: each candle page lists its real photographs
  // (absolute URLs) so search engines can index them with the page.
  return [...pages, ...products.map(p => ({
    url: `${base}/shop/${p.id}`, changeFrequency: "weekly" as const, priority: 0.7,
    ...(p.images?.length
      ? { images: p.images.map((u) => (u.startsWith("http") ? u : `${base}${u.startsWith("/") ? "" : "/"}${u}`)) }
      : {}),
  }))];
}
