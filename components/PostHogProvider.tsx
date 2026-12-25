"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { isTrackablePath, sanitizeAnalyticsUrl, scrubAnalyticsProperties } from "@/lib/analytics-url";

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
  if (!isTrackablePath(window.location.pathname)) return Promise.resolve(null);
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
          // Reward QR codes live in /reward/{code} URLs and search terms
          // in query strings — neither may reach analytics. Drop events
          // from untrackable pages and strip every query string.
          before_send: (event) => {
            if (!event) return null;
            return scrubAnalyticsProperties(event.properties) ? event : null;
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

  useEffect(() => {
    if (!key || !pathname || !isTrackablePath(pathname)) return;
    const url = sanitizeAnalyticsUrl(window.location.origin + pathname);
    if (!url) return;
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
  }, [pathname]);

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
