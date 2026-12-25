"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { isTrackablePath, sanitizeAnalyticsUrl, scrubAnalyticsProperties } from "@/lib/analytics-url";
import { CONSENT_EVENT, readConsent } from "@/lib/consent";
import { analyticsAllowed } from "@/lib/round2-core";
import { sanitizeFunnelProps, type FunnelEvent } from "@/lib/round3-core";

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
const queuedEvents: Array<{ event: string; props: Record<string, string | number> }> = [];

/** Consent-gated funnel event (product view, add to bag, checkout,
 *  purchase). No-ops entirely unless analytics consent was granted;
 *  properties pass an allow-list so PII/coupon codes can never ride
 *  along. Events before the library loads are queued like pageviews. */
export function captureFunnel(event: FunnelEvent, props: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !key) return;
  if (!analyticsAllowed(readConsent())) return;
  if (!isTrackablePath(window.location.pathname)) return;
  const clean = sanitizeFunnelProps(props);
  if (client) { client.capture(event, clean); return; }
  queuedEvents.push({ event, props: clean });
  void load();
}

function load(): Promise<PostHog | null> {
  if (client) return Promise.resolve(client);
  if (!key || typeof window === "undefined") return Promise.resolve(null);
  // DPDP consent gate: PostHog is not even downloaded until the visitor
  // accepts analytics. On decline nothing loads, queues or sends.
  if (!analyticsAllowed(readConsent())) return Promise.resolve(null);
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
        for (const e of queuedEvents.splice(0)) posthog.capture(e.event, e.props);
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
    if (!analyticsAllowed(readConsent())) return; // no queue before consent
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
  useEffect(() => {
    const onConsent = (e: Event) => {
      const choice = (e as CustomEvent<string>).detail;
      if (choice === "granted") {
        // Start analytics now, with the current page as first pageview.
        if (isTrackablePath(window.location.pathname)) {
          const url = sanitizeAnalyticsUrl(window.location.origin + window.location.pathname);
          if (url && !client) queuedPageviews.push(url);
        }
        void load();
      } else if (choice === "denied") {
        queuedPageviews.length = 0;
        queuedEvents.length = 0;
        if (client) {
          client.opt_out_capturing();
          client.reset();
        }
      }
    };
    window.addEventListener(CONSENT_EVENT, onConsent);
    return () => window.removeEventListener(CONSENT_EVENT, onConsent);
  }, []);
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
