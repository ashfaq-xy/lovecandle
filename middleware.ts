import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Detection-only honeypot + honeytoken: these paths have no legitimate use
// on this site. Any hit is automated probing. We log it (visible in Vercel
// function logs) and answer a plain 404 — no decoy secret body is served,
// so scanners cannot report a false leak. Nothing hacks back.
//
// Honeytoken marker: CANARY_LOVECANDLE_HONEYTOKEN
// Every decoy value below contains this marker, so (a) it is instantly
// recognisable as fake to the site owner and (b) if anyone ever tries to
// USE one of these values against this site, the middleware logs a
// "honeytoken_use_attempt" event. Search Vercel logs for
// "honeytoken_hit" / "honeytoken_use_attempt" to see hits.
const HONEYTOKEN_MARKER = "CANARY_LOVECANDLE_HONEYTOKEN";

const HONEYPOT_EXACT = new Set([
  "/wp-login.php",
  "/phpmyadmin",
  "/administrator",
  "/admin-old",
]);

const HONEYPOT_PREFIXES = ["/wp-admin", "/phpmyadmin/", "/.git/"];

// Decoy config paths: served a fake .env-style body with canary values.
const DECOY_ENV_PATHS = new Set([
  "/.env",
  "/.env.local",
  "/.env.production",
  "/.env.backup",
  "/.env.old",
  "/backup.env",
]);


function isHoneypotPath(pathname: string): boolean {
  if (HONEYPOT_EXACT.has(pathname)) return true;
  return HONEYPOT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : prefix + "/"),
  );
}

function clientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get("x-forwarded-for");
  return (
    forwardedFor?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function logEvent(req: NextRequest, event: string, pathname: string) {
  console.warn(
    JSON.stringify({
      event,
      marker: HONEYTOKEN_MARKER,
      path: pathname,
      method: req.method,
      ip: clientIp(req),
      ua: req.headers.get("user-agent") || "",
      ts: new Date().toISOString(),
    }),
  );
}

// Round 5 (SEO): descriptive product slugs. Old code URLs (/shop/LC-009)
// 301 to the slug so printed/shared links keep working; www 301s to apex.
const LEGACY_PRODUCT_SLUGS: Record<string, string> = {
  "lc-001": "christmas-tree-candle",
  "lc-002": "peony-candle",
  "lc-003": "snow-flake-candle",
  "lc-004": "daisy-candle",
  "lc-005": "mini-rose-candle",
  "lc-006": "wide-christmas-candle",
  "lc-007": "wide-flower-candle",
  "lc-008": "mini-jar-candle",
  "lc-009": "red-heart-jar-candle",
  "lc-010": "pink-heart-jar-candle",
};

// Old descriptive slug before the 1 Jan 2027 rename.
const RENAMED_PRODUCT_SLUGS: Record<string, string> = {
  "jar-candle": "red-heart-jar-candle",
};

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const host = req.headers.get("host") || "";
  if (host.startsWith("www.")) {
    const url = req.nextUrl.clone();
    url.protocol = "https:";
    url.host = host.slice(4).split(":")[0];
    return NextResponse.redirect(url, 301);
  }
  const legacy = pathname.match(/^\/shop\/(lc-\d{3})\/?$/i);
  if (legacy && LEGACY_PRODUCT_SLUGS[legacy[1].toLowerCase()]) {
    const url = req.nextUrl.clone();
    url.pathname = `/shop/${LEGACY_PRODUCT_SLUGS[legacy[1].toLowerCase()]}`;
    return NextResponse.redirect(url, 301);
  }
  const renamed = pathname.match(/^\/shop\/([a-z0-9-]+)\/?$/i);
  if (renamed && RENAMED_PRODUCT_SLUGS[renamed[1].toLowerCase()]) {
    const url = req.nextUrl.clone();
    url.pathname = `/shop/${RENAMED_PRODUCT_SLUGS[renamed[1].toLowerCase()]}`;
    return NextResponse.redirect(url, 301);
  }

  // Origin check on state-changing admin APIs (defence in depth beside
  // the SameSite=Lax session cookie). A present-but-foreign Origin is
  // rejected; a missing Origin (non-browser client) still needs the
  // admin session cookie, which is checked in each route.
  if (pathname.startsWith("/api/admin/") && req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      let ok = false;
      try { ok = new URL(origin).host === req.headers.get("host"); } catch { ok = false; }
      if (!ok) {
        return new NextResponse(JSON.stringify({ ok: false, message: "Request origin not allowed." }), {
          status: 403, headers: { "content-type": "application/json" },
        });
      }
    }
  }

  // Honeytoken use-detection: a real customer never sends our canary
  // marker. If it shows up in an auth header, someone took the decoy
  // bait and is trying to use it. Log and reject; nothing else changes.
  const authHeader = req.headers.get("authorization") || "";
  const apiKeyHeader = req.headers.get("x-api-key") || "";
  if (
    authHeader.includes(HONEYTOKEN_MARKER) ||
    apiKeyHeader.includes(HONEYTOKEN_MARKER)
  ) {
    logEvent(req, "honeytoken_use_attempt", pathname);
    return new NextResponse("Unauthorized", {
      status: 401,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // Decoy config paths: log the hit, answer a plain 404. Serving fake
  // secrets with 200 risks a scanner or payment reviewer reporting a
  // false leak; the log line keeps the detection value.
  if (DECOY_ENV_PATHS.has(pathname) || pathname === "/.git/config") {
    logEvent(req, "honeytoken_hit", pathname);
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
      },
    });
  }

  if (!isHoneypotPath(pathname)) {
    // Content-Security-Policy in report-only mode first: it must not
    // silently break Razorpay Checkout (checkout.js + bank/UPI iframes).
    // Once reports are clean in production, switch the header name to
    // Content-Security-Policy to enforce it.
    const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}' https://checkout.razorpay.com https://*.posthog.com`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.razorpay.com https://*.posthog.com",
      "frame-src https://*.razorpay.com https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self' https://*.razorpay.com",
      // Violations are collected at /api/csp-report while the policy is
      // report-only; enforcement waits until reports are clean and the
      // Razorpay checkout flow is verified under the enforced policy.
      "report-uri /api/csp-report",
    ].join("; ");
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-nonce", nonce);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("Content-Security-Policy-Report-Only", csp);
    return res;
  }

  logEvent(req, "honeypot_hit", pathname);

  return new NextResponse("Not Found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export const config = {
  matcher: [
    // All pages (for the CSP header) except Next internals and static
    // files; the honeypot paths above are matched explicitly as well.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|txt|xml)$).*)",
    "/wp-admin",
    "/wp-admin/:path*",
    "/wp-login.php",
    "/phpmyadmin",
    "/phpmyadmin/:path*",
    "/.env",
    "/.env.local",
    "/.env.production",
    "/.env.backup",
    "/.env.old",
    "/backup.env",
    "/.git/config",
    "/.git/:path*",
    "/administrator",
    "/admin-old",
  ],
};
