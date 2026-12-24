"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// PostHog analytics, env-gated: with no NEXT_PUBLIC_POSTHOG_KEY set the
// provider renders children only and nothing is loaded or sent, so the
// site works exactly as before until the key is added in Vercel.
// posthog-js loads via dynamic import once the page is idle instead of a
// static import, so its ~100 KB never sits in the first-load bundle of
// every page (Lighthouse "unused JavaScript"). Pageviews before the
// library arrives are queued and sent once it is ready.
const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

type PostHog = typeof import("posthog-js").default;
let client: PostHog | null = null;
let loading: Promise<PostHog | null> | null = null;
const queuedPageviews: string[] = [];

function load(): Promise<PostHog | null> {
  if (client) return Promise.resolve(client);
  if (!key || typeof window === "undefined") return Promise.resolve(null);
  if (window.location.pathname.startsWith("/admin")) return Promise.resolve(null);
  if (!loading) {
    loading = import("posthog-js")
      .then((mod) => {
        const posthog = mod.default;
        posthog.init(key, {
          api_host: host,
          capture_pageview: false,
          capture_pageleave: true,
          autocapture: true,
          disable_session_recording: true,
          person_profiles: "identified_only",
          before_send: (event) => {
            const url = String(event?.properties?.$current_url || "");
            if (url.includes("/admin")) return null;
            return event;
          },
        });
        client = posthog;
        for (const url of queuedPageviews.splice(0)) {
          posthog.capture("$pageview", { $current_url: url });
        }
        return posthog;
      })
      .catch(() => null);
  }
  return loading;
}

function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!key || !pathname || pathname.startsWith("/admin")) return;
    const query = searchParams?.toString();
    const url = window.location.origin + pathname + (query ? `?${query}` : "");
    if (client) {
      client.capture("$pageview", { $current_url: url });
      return;
    }
    queuedPageviews.push(url);
    const start = () => void load();
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(start, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(start, 1500);
    return () => window.clearTimeout(id);
  }, [pathname, searchParams]);

  return null;
}

export default function PostHogProvider({ children }: { children: React.ReactNode }) {
  return (
    <>
      {key ? (
        <Suspense fallback={null}>
          <PageviewTracker />
        </Suspense>
      ) : null}
      {children}
    </>
  );
}
