// Ping IndexNow (Bing/Yandex) with every sitemap URL.
// Usage: node scripts/indexnow-ping.mjs
// The key file must be live at https://lovecandle.in/<key>.txt first.
const KEY = "6167d46104b148f7bc75a96374dccfdb";
const SITE = "https://lovecandle.in";

const sitemap = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (!urls.length) {
  console.error("No URLs found in sitemap — aborting.");
  process.exit(1);
}
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: "lovecandle.in",
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: urls,
  }),
});
console.log(`IndexNow ping: ${urls.length} URLs, HTTP ${res.status}`);
if (![200, 202].includes(res.status)) process.exit(1);
