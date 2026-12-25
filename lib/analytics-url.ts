// Analytics URL hygiene. Reward QR codes live in /reward/{code} URLs and
// search terms live in query strings — neither may ever reach analytics.
// Returns the URL safe to send (origin + pathname only), or null when the
// page must not be tracked at all (admin, reward claim pages).

export function sanitizeAnalyticsUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const path = url.pathname;
  if (path === "/admin" || path.startsWith("/admin/")) return null;
  if (path === "/reward" || path.startsWith("/reward/")) return null;
  return url.origin + path;
}

export function isTrackablePath(pathname: string): boolean {
  return !(
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/reward" ||
    pathname.startsWith("/reward/")
  );
}

/** Scrub every URL-shaped property on an analytics event in place.
 *  Returns false when the whole event must be dropped. */
export function scrubAnalyticsProperties(
  properties: Record<string, unknown> | undefined
): boolean {
  if (!properties) return true;
  for (const key of Object.keys(properties)) {
    const value = properties[key];
    if (typeof value !== "string") continue;
    if (/url|referrer|pathname/i.test(key)) {
      if (value.startsWith("http://") || value.startsWith("https://")) {
        const clean = sanitizeAnalyticsUrl(value);
        if (clean === null) return false;
        properties[key] = clean;
      } else if (value.startsWith("/")) {
        if (!isTrackablePath(value.split("?")[0])) return false;
        properties[key] = value.split("?")[0];
      }
    }
  }
  return true;
}
