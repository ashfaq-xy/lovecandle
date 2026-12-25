"use client";
import { TableSkeleton, adminFetch } from "./shared";
import { useEffect, useState } from "react";

type SeoData = {
  sitemapUrl: string;
  robotsUrl: string;
  indexNowKeyLocation: string;
  pageCount: number;
  urls: { url: string; lastModified: string }[];
};

const CHECKLIST = [
  "Google Search Console: open the lovecandle.in property and check Pages → Indexing for errors.",
  "Use URL Inspection on the home page, /shop and one product page, then Request Indexing for each.",
  "Confirm the sitemap shows Success with the new page count (Sitemaps → /sitemap.xml).",
  "After any big change, press the IndexNow button below so Bing/Yandex recrawl quickly.",
  "Check Performance weekly — impressions first, clicks later. New sites take days to weeks to appear.",
];

export default function SeoSection() {
  const [data, setData] = useState<SeoData | null>(null);
  const [error, setError] = useState("");
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState("");

  useEffect(() => {
    adminFetch("/api/admin/seo")
      .then((r) => r.json())
      .then((d) => (d.ok ? setData(d) : setError(d.message || "Could not load SEO status.")))
      .catch(() => setError("Could not load SEO status."));
  }, []);

  const ping = async () => {
    setPinging(true);
    setPingResult("");
    try {
      const res = await adminFetch("/api/admin/seo", { method: "POST" });
      const d = await res.json();
      setPingResult(d.message || "Ping finished.");
    } catch {
      setPingResult("Could not reach IndexNow. Please try again in a few minutes.");
    } finally {
      setPinging(false);
    }
  };

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <TableSkeleton label="Loading SEO status…" />;
  return (
    <div>
      <p>
        <strong>{data.pageCount} pages</strong> in the sitemap. Canonical domain: lovecandle.in
        (www and deployment URLs point back to it).
      </p>
      <ul>
        <li>
          Sitemap:{" "}
          <a href={data.sitemapUrl} target="_blank" rel="noreferrer">
            {data.sitemapUrl}
          </a>
        </li>
        <li>
          Robots:{" "}
          <a href={data.robotsUrl} target="_blank" rel="noreferrer">
            {data.robotsUrl}
          </a>
        </li>
        <li>
          IndexNow key file:{" "}
          <a href={data.indexNowKeyLocation} target="_blank" rel="noreferrer">
            {data.indexNowKeyLocation}
          </a>
        </li>
        <li>
          Google Search Console:{" "}
          <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">
            search.google.com/search-console
          </a>{" "}
          (sign in with the account that verified lovecandle.in)
        </li>
      </ul>
      <button type="button" onClick={ping} disabled={pinging}>
        {pinging ? "Pinging IndexNow…" : "Ping IndexNow (Bing/Yandex) with all sitemap URLs"}
      </button>
      {pingResult && <p role="status">{pingResult}</p>}
      <h2>Indexing checklist</h2>
      <ol>
        {CHECKLIST.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      <h2>Sitemap pages</h2>
      <ul>
        {data.urls.map((u) => (
          <li key={u.url}>
            <a href={u.url} target="_blank" rel="noreferrer">
              {u.url}
            </a>{" "}
            — last modified {u.lastModified}
          </li>
        ))}
      </ul>
    </div>
  );
}
