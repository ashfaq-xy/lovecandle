import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Detection-only honeypot + honeytoken: these paths have no legitimate use
// on this site. Any hit is automated probing. We log it (visible in Vercel
// function logs) and, for the decoy config paths, serve obviously-fake
// canary values. No real secret is ever served here, no other routes are
// affected, and nothing hacks back — detection only.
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

const DECOY_ENV_BODY = [
  "# LOVE CANDLE production config (decoy — canary values, not real secrets)",
  `DATABASE_URL=postgres://canary:${HONEYTOKEN_MARKER}_f4eec1fec7d049d9ffb866ca@canary.invalid:5432/lovecandle`,
  `ADMIN_SECRET=${HONEYTOKEN_MARKER}_admin_f4eec1fec7d049d9ffb866ca`,
  `RAZORPAY_KEY_ID=rzp_test_${HONEYTOKEN_MARKER}`,
  `RAZORPAY_KEY_SECRET=${HONEYTOKEN_MARKER}_rzp_f4eec1fec7d049d9ffb866ca`,
  `CAPTCHA_SECRET=${HONEYTOKEN_MARKER}_captcha_f4eec1fec7d049d9ffb866ca`,
  `NEXTAUTH_SECRET=${HONEYTOKEN_MARKER}_auth_f4eec1fec7d049d9ffb866ca`,
  "",
].join("\n");

const DECOY_GIT_CONFIG_BODY = [
  "[core]",
  "\trepositoryformatversion = 0",
  "\tfilemode = true",
  "\tbare = false",
  '[remote "origin"]',
  `\turl = https://${HONEYTOKEN_MARKER}_f4eec1fec7d049d9ffb866ca@canary.invalid/lovecandle.git`,
  "\tfetch = +refs/heads/*:refs/remotes/origin/*",
  '[branch "main"]',
  "\tremote = origin",
  "\tmerge = refs/heads/main",
  "",
].join("\n");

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

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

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

  // Decoy config paths: log the hit, serve fake canary values.
  if (DECOY_ENV_PATHS.has(pathname) || pathname === "/.git/config") {
    logEvent(req, "honeytoken_hit", pathname);
    return new NextResponse(
      pathname === "/.git/config" ? DECOY_GIT_CONFIG_BODY : DECOY_ENV_BODY,
      {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          "x-robots-tag": "noindex, nofollow",
        },
      },
    );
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
