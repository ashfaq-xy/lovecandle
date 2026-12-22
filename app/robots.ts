import type { MetadataRoute } from "next";
const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://lovecandle.vercel.app").replace(/\/$/, "");
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: "/", disallow: ["/wishlist", "/admin", "/api/"] }, sitemap: `${base}/sitemap.xml` }; }
