"use client";
import { useEffect } from "react";
import Link from "next/link";
import { maybeReloadForChunkError } from "@/lib/chunk-reload";

// Friendly error boundary: a rendering fault should never leave a
// customer on a blank page. A stale-chunk error after a deploy reloads
// once by itself (never on checkout); anything else shows Try again.
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    maybeReloadForChunkError(error);
  }, [error]);
  return (
    <div className="wrap wl-empty" style={{ padding: "80px 0" }}>
      <h1 style={{ fontSize: "clamp(2.2rem,5vw,3.6rem)" }}>Something went wrong.</h1>
      <p>Sorry — this page hit a problem. Please try again, or message us on WhatsApp and we will help you order.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
      <Link href="/shop" className="btn">Browse the candles</Link>
    </div>
  );
}
