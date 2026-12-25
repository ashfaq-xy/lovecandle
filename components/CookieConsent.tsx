"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { OPEN_COOKIE_SETTINGS_EVENT, readConsent, writeConsent } from "@/lib/consent";
import type { ConsentChoice } from "@/lib/round2-core";

// Consent banner: shown until the visitor chooses, and again whenever
// "Cookie settings" is tapped (footer / privacy page). Analytics
// (PostHog) is not loaded at all before a grant — see PostHogProvider.
export default function CookieConsent() {
  const [choice, setChoice] = useState<ConsentChoice | "loading">("loading");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setChoice(readConsent());
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  if (choice === "loading" || (choice !== null && !open)) return null;

  const decide = (c: "granted" | "denied") => {
    writeConsent(c);
    setChoice(c);
    setOpen(false);
  };

  return (
    <div className="cookie-bar" role="dialog" aria-label="Cookie choices" aria-describedby="cookie-bar-text">
      <p id="cookie-bar-text">
        We use essential storage for your bag and wishlist. With your permission, we also use
        privacy-focused analytics (PostHog) to understand how the shop is used. No analytics
        runs unless you accept. See our <Link href="/privacy">privacy policy</Link>.
      </p>
      <div className="cookie-actions">
        <button type="button" className="btn btn-sm" onClick={() => decide("denied")}>Reject analytics</button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => decide("granted")}>Accept analytics</button>
      </div>
    </div>
  );
}
