"use client";
import { CONSENT_KEY, consentRecord, parseConsent, type ConsentChoice } from "./round2-core";

// Cookie/analytics consent (DPDP): analytics loads only after an
// explicit grant. The choice is kept in localStorage and can be changed
// any time from the footer / privacy page ("Cookie settings"), which
// fires the event below to reopen the banner.
export const CONSENT_EVENT = "lc-consent-change";
export const OPEN_COOKIE_SETTINGS_EVENT = "lc-open-cookie-settings";

export function readConsent(): ConsentChoice {
  try { return parseConsent(localStorage.getItem(CONSENT_KEY)); } catch { return null; }
}
export function writeConsent(choice: "granted" | "denied") {
  try { localStorage.setItem(CONSENT_KEY, consentRecord(choice)); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
}
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
}
