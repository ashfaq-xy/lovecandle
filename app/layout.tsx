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
import { site } from "@/data/config";
import { getLegalSettings } from "@/lib/legal-settings";

const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://lovecandle.in").replace(/\/$/, "");
export const metadata: Metadata = {
  metadataBase: new URL(base),
  title: { default: "LOVE CANDLE — Light of Love", template: "%s — LOVE CANDLE" },
  description: "LOVE CANDLE — scented candles and thoughtful gifting. Explore the Scent Archive and find a fragrance that feels like you. Light of love.",
  openGraph: { type: "website", siteName: "LOVE CANDLE", title: "LOVE CANDLE — Light of Love", description: "Scented candles and thoughtful gifting.", images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "LOVE CANDLE — light of love" }] },
  twitter: { card: "summary_large_image" },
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
    address: { "@type": "PostalAddress", streetAddress: site.address, addressCountry: "IN" },
    sameAs: [site.instagram],
  };
  return (
    <html lang="en">
      <body>
        <ServiceWorker />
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
      </body>
    </html>
  );
}
