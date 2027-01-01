// Deploy white-screen guard (owner request, 2 Jan 2027).
//
// After a new deploy, a tab opened before the deploy can ask for an old
// hashed JS chunk that no longer exists on the server. The request 404s
// and the customer is left on a blank page. Reloading once fetches the
// new build. The 10-second gap stops a reload loop if the new build is
// broken too, and checkout is excluded so a filled form or a payment in
// progress is never thrown away by an automatic reload.

export const CHUNK_RELOAD_KEY = "lc-chunk-reload-at";
export const CHUNK_RELOAD_GAP_MS = 10_000;

const CHUNK_ERROR_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
];

export function isChunkLoadError(value: unknown): boolean {
  if (!value) return false;
  const text =
    value instanceof Error
      ? `${value.name} ${value.message}`
      : typeof value === "string"
        ? value
        : typeof value === "object" && "message" in value
          ? String((value as { message: unknown }).message)
          : "";
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

export function shouldChunkReload({
  pathname,
  now,
  lastReloadAt,
}: {
  pathname: string;
  now: number;
  lastReloadAt: number | null;
}): boolean {
  // Never auto-reload checkout: the customer may have a filled form or a
  // payment in progress. The error boundary's "Try again" stays there.
  if (pathname === "/checkout" || pathname.startsWith("/checkout/")) return false;
  if (lastReloadAt !== null && now - lastReloadAt < CHUNK_RELOAD_GAP_MS) return false;
  return true;
}
