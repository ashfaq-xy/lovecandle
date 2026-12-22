"use client";

import { Suspense, useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";

// PostHog analytics, env-gated: with no NEXT_PUBLIC_POSTHOG_KEY set the
// provider renders children only and nothing is loaded or sent, so the
// site works exactly as before until the key is added in Vercel.
const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

let started = false;

function init() {
  if (started || !key || typeof window === "undefined") return;
  // Never track the admin area.
  if (window.location.pathname.startsWith("/admin")) return;
  started = true;
  posthog.init(key, {
    api_host: host,
    // Pageviews are captured manually below so App Router route
    // changes are counted once each.
    capture_pageview: false,
    capture_pageleave: true,
    autocapture: true,
    // Privacy + free-quota choices: no session recording, and no
    // person profiles for anonymous visitors.
    disable_session_recording: true,
    person_profiles: "identified_only",
    // Drop anything that would be sent from an admin page, even if
    // the visitor navigated there after analytics started.
    before_send: (event) => {
      const url = String(event?.properties?.$current_url || "");
      if (url.includes("/admin")) return null;
      return event;
    },
  });
}

function PageviewTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!key || !pathname || pathname.startsWith("/admin")) return;
    init();
    if (!started) return;
    const query = searchParams?.toString();
    posthog.capture("$pageview", {
      $current_url: window.location.origin + pathname + (query ? `?${query}` : ""),
    });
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
