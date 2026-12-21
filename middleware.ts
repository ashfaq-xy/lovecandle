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
    return NextResponse.next();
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
