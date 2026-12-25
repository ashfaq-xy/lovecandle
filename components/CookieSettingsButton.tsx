"use client";
import { openCookieSettings } from "@/lib/consent";

export default function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? "link-btn"} onClick={openCookieSettings}>
      Cookie settings
    </button>
  );
}
