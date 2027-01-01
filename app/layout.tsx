import "@fontsource/cormorant-garamond/latin-300.css";
import "@fontsource/cormorant-garamond/latin-400.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-400-italic.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource-variable/jost/index.css";
import "./globals.css";
import "@/styles/shared.css";
import "@/styles/micro.css";
import type { Metadata, Viewport } from "next";
import { CartProvider } from "@/lib/cart";
import { WishlistProvider } from "@/lib/wishlist";
import { ProductsProvider } from "@/lib/products-context";
import { getProducts } from "@/lib/products-server";
import PostHogProvider from "@/components/PostHogProvider";
import ShopChrome from "@/components/ShopChrome";
import ServiceWorker from "@/components/ServiceWorker";
import ChunkReloadGuard from "@/components/ChunkReloadGuard";
import { site } from "@/data/config";
import { SITE_URL } from "@/lib/seo-core";
import { getLegalSettings } from "@/lib/legal-settings";

const base = SITE_URL; // canonical host is always the apex, even on www / vercel.app
export const metadata: Metadata = {
  metadataBase: new URL(base),
  title: { default: "Scented Soy Wax Candles in India — LOVE CANDLE", template: "%s — LOVE CANDLE" },
  description: "Hand-poured scented soy wax candles made in Delhi and delivered across India. Shop floral, fresh, woody and romantic candles, plus candle gifts for every occasion.",
  alternates: { canonical: base },
  openGraph: { type: "website", siteName: "LOVE CANDLE", locale: "en_IN", title: "Scented Soy Wax Candles in India — LOVE CANDLE", description: "Hand-poured scented soy wax candles and thoughtful candle gifts, delivered across India.", url: base, images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "LOVE CANDLE — scented soy wax candles, hand-poured in India" }] },
  twitter: { card: "summary_large_image", title: "Scented Soy Wax Candles in India — LOVE CANDLE", description: "Hand-poured scented soy wax candles and thoughtful candle gifts, delivered across India.", images: ["/og.jpg"] },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#F3EEE3" };

// Prices can change from the admin at any time, so pages render per request
// with the merged catalogue (JSON + admin overrides) instead of build-time data.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [catalogue, legal] = await Promise.all([getProducts(), getLegalSettings()]);
  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "LOVE CANDLE",
    url: base,
    email: site.email,
    telephone: `+${site.whatsapp}`,
    contactPoint: [
      { "@type": "ContactPoint", contactType: "customer service", email: site.email, telephone: `+${site.whatsapp}`, areaServed: "IN", availableLanguage: ["en", "hi"] },
      { "@type": "ContactPoint", contactType: "customer support", email: site.supportEmail, telephone: `+${site.whatsapp}`, areaServed: "IN", availableLanguage: ["en", "hi"] },
    ],
    address: { "@type": "PostalAddress", streetAddress: site.address, addressCountry: "IN" },
    logo: `${base}/logo.jpg`,
    sameAs: [site.instagram],
  };
  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "LOVE CANDLE",
    url: base,
    inLanguage: "en-IN",
    publisher: { "@type": "Organization", name: "LOVE CANDLE", url: base },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${base}/shop?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
  return (
    <html lang="en">
      <body>
        <ServiceWorker />
        <ChunkReloadGuard />
        <PostHogProvider>
        <ProductsProvider products={catalogue}>
        <CartProvider>
          <WishlistProvider>
            <ShopChrome legal={legal}>{children}</ShopChrome>
          </WishlistProvider>
        </CartProvider>
        </ProductsProvider>
        </PostHogProvider>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd).replace(/</g, "\\u003c") }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteLd).replace(/</g, "\\u003c") }} />
      </body>
    </html>
  );
}
