import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Detection-only honeypot: these paths have no legitimate use on this site.
// Any hit is automated probing. We log it (visible in Vercel function logs)
// and return a plain 404. No other routes are affected.
const HONEYPOT_EXACT = new Set([
  "/wp-login.php",
  "/phpmyadmin",
  "/.env",
  "/.git/config",
  "/administrator",
  "/admin-old",
]);

const HONEYPOT_PREFIXES = ["/wp-admin", "/phpmyadmin/", "/.git/"];

function isHoneypotPath(pathname: string): boolean {
  if (HONEYPOT_EXACT.has(pathname)) return true;
  return HONEYPOT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : prefix + "/"),
  );
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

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

  const forwardedFor = req.headers.get("x-forwarded-for");
  const ip =
    forwardedFor?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  console.warn(
    JSON.stringify({
      event: "honeypot_hit",
      path: pathname,
      method: req.method,
      ip,
      ua: req.headers.get("user-agent") || "",
      ts: new Date().toISOString(),
    }),
  );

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
    "/.git/config",
    "/.git/:path*",
    "/administrator",
    "/admin-old",
  ],
};
