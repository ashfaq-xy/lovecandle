import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/seo-core";

/** One place for public-page metadata: unique keyword title, description,
 *  apex canonical, Open Graph and Twitter cards on every page. */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
  image?: string;
  type?: "website" | "article";
}): Metadata {
  const url = SITE_URL + (opts.path === "/" ? "" : opts.path);
  const fullTitle = opts.absoluteTitle ? opts.title : `${opts.title} — ${SITE_NAME}`;
  const image = opts.image ?? "/og.jpg";
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      type: opts.type ?? "website",
      siteName: SITE_NAME,
      locale: "en_IN",
      title: fullTitle,
      description: opts.description,
      url,
      images: [{ url: image, width: 1200, height: 630, alt: `${SITE_NAME} — scented soy wax candles, hand-poured in India` }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: opts.description,
      images: [image],
    },
    robots: { index: true, follow: true },
  };
}
