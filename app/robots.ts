import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo-core";

// Public pages crawlable; private/transactional surfaces blocked here and
// also carry noindex metadata. Checkout is the bag drawer (no URL).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/order-status", "/reward", "/wishlist", "/thank-you"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
