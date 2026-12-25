import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/products-server";
import { sitemapEntries } from "@/lib/seo-core";

// All public pages and products with real lastmod dates (lib/seo-core).
// Noindex pages (order-status, reward, wishlist, thank-you, admin) are
// deliberately absent.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalogue = await getProducts();
  return sitemapEntries(catalogue) as MetadataRoute.Sitemap;
}
