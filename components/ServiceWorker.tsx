"use client";
import { useEffect } from "react";

// Registers the offline-fallback service worker (production only, so
// local development is never served stale pages).
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline support is a progressive enhancement */
    });
  }, []);
  return null;
}
