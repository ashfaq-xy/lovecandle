import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { getProducts } from "@/lib/products-server";
import { INDEXNOW_KEY_LOCATION, SITE_URL, indexNowPayload, sitemapEntries } from "@/lib/seo-core";

export const dynamic = "force-dynamic";

// Admin SEO panel data: sitemap contents + IndexNow key status.
export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const entries = sitemapEntries(await getProducts());
  return json({
    ok: true,
    sitemapUrl: `${SITE_URL}/sitemap.xml`,
    robotsUrl: `${SITE_URL}/robots.txt`,
    indexNowKeyLocation: INDEXNOW_KEY_LOCATION,
    pageCount: entries.length,
    urls: entries.map((e) => ({ url: e.url, lastModified: e.lastModified })),
  });
}

// Ping IndexNow (Bing/Yandex) with every sitemap URL.
export async function POST() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const entries = sitemapEntries(await getProducts());
  const payload = indexNowPayload(entries.map((e) => e.url));
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8_000),
    });
    return json({
      ok: res.status === 200 || res.status === 202,
      status: res.status,
      submitted: payload.urlList.length,
      message:
        res.status === 200 || res.status === 202
          ? `Submitted ${payload.urlList.length} URLs to IndexNow (Bing/Yandex).`
          : `IndexNow answered HTTP ${res.status}. Check the key file is live, then try again.`,
    });
  } catch {
    return bad("Could not reach IndexNow. Please try again in a few minutes.", 502);
  }
}
