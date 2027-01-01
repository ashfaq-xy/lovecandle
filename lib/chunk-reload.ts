import {
  CHUNK_RELOAD_KEY,
  isChunkLoadError,
  shouldChunkReload,
} from "@/lib/chunk-reload-core";

// Returns true when a reload was triggered. Safe to call from both the
// window error listeners and the React error boundary; the sessionStorage
// timestamp makes the second call a no-op inside the 10-second gap.
export function maybeReloadForChunkError(value: unknown): boolean {
  if (typeof window === "undefined") return false;
  if (!isChunkLoadError(value)) return false;
  let lastReloadAt: number | null = null;
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    const parsed = raw === null ? NaN : Number(raw);
    lastReloadAt = Number.isFinite(parsed) ? parsed : null;
  } catch {
    lastReloadAt = null;
  }
  const now = Date.now();
  if (!shouldChunkReload({ pathname: window.location.pathname, now, lastReloadAt })) {
    return false;
  }
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    /* storage blocked: still reload once rather than strand the customer */
  }
  window.location.reload();
  return true;
}
