/** Security headers for every route.
 * A full script/style CSP is deliberately deferred: Next.js inline scripts
 * and Razorpay Checkout (checkout.js + bank/UPI pages inside its iframe)
 * need a nonce-based policy and browser testing to avoid silently breaking
 * payments. The directives below block framing/clickjacking and common
 * content-sniffing/referrer leaks without touching checkout. */
const baseHeaders = [
  // HSTS: browsers must use HTTPS for this domain for a year, including
  // subdomains. The site is HTTPS-only on Vercel, so this is safe.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
];

const adminHeaders = [
  ...baseHeaders.filter((h) => h.key !== "Referrer-Policy"),
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Cache-Control", value: "no-store" },
];

export default {
  // Round 5 (SEO/performance): modern image formats + long optimizer cache.
  images: { formats: ["image/avif", "image/webp"], minimumCacheTTL: 86400 },
  async headers() {
    // Admin rules come last so their stricter values win on those paths.
    return [
      { source: "/:path*", headers: baseHeaders },
      { source: "/admin", headers: adminHeaders },
      { source: "/admin/:path*", headers: adminHeaders },
      { source: "/api/admin/:path*", headers: adminHeaders },
    ];
  },
};
