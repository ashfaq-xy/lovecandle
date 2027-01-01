"use client";
import { useEffect } from "react";
import { maybeReloadForChunkError } from "@/lib/chunk-reload";

// After a deploy, an already-open tab can request an old JS chunk that no
// longer exists and land on a white screen. Reload once (10-second gap
// guard in lib/chunk-reload-core) so the customer gets the new build.
// Normal errors never reload, and checkout is excluded there.
export default function ChunkReloadGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      maybeReloadForChunkError(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      maybeReloadForChunkError(event.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
