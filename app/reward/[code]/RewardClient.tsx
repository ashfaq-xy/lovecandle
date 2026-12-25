"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { waLink, loyaltyConfig } from "@/lib/loyalty/config";
import { IconCheck } from "@/components/Icons";

const phoneOk = (v: string) => {
  const d = v.replace(/\D/g, "");
  const ten = d.length > 10 ? d.slice(-10) : d;
  return /^[6-9]\d{9}$/.test(ten);
};

type View =
  | { kind: "ready" }
  | { kind: "loading" }
  | { kind: "coupon"; coupon: { code: string; value: number; minOrder: number; expiryLabel: string }; fresh: boolean }
  | { kind: "already" | "invalid" | "redeemed" | "expired" | "error" };

export default function RewardClient({ code }: { code: string }) {
  const [view, setView] = useState<View>({ kind: "ready" });
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Explicit tap to claim: opening the page alone (or a crawler/preview
  // fetching the link) must never burn the card's one coupon.
  const claim = () => {
    setView({ kind: "loading" });
    fetch("/api/reward/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }), signal: AbortSignal.timeout(15_000) })
      .then((r) => r.json())
      .then((j) => setView(j.ok ? j.view : { kind: "error" }))
      .catch(() => setView({ kind: "error" }));
  };

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  }, []);

  const savePhone = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setPhoneMsg(null);
    if (!consent) { setPhoneMsg({ ok: false, text: "Please tick the consent box so we may save your number for offers." }); setBusy(false); return; }
    try {
      const r = await fetch("/api/reward/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, phone, consent }), signal: AbortSignal.timeout(15_000) });
      const j = await r.json();
      setPhoneMsg(j.ok ? { ok: true, text: "Thank you! Your number has been saved." } : { ok: false, text: j.message || "Could not save. Please try again." });
      if (j.ok) { setSaved(true); clearTimeout(savedTimer.current); savedTimer.current = setTimeout(() => setSaved(false), 2400); }
    } catch { setPhoneMsg({ ok: false, text: "Network issue. Please try again." }); }
    setBusy(false);
  };

  if (view.kind === "ready") return (
    <div className="rwd-card">
      <p className="eyebrow">LOVE CANDLE · Thank you!</p>
      <h1>Your reward is waiting</h1>
      <p className="rwd-sub">Tap below to claim your coupon. It can be claimed only once, on this phone.</p>
      <button type="button" className="btn btn-primary btn-block" onClick={claim}>Claim my reward</button>
    </div>
  );

  if (view.kind === "loading") return (
    <div className="rwd-card">
      <div className="rwd-skel" aria-hidden="true">
        <span className="shim rwd-skel-t" /><span className="shim rwd-skel-v" /><span className="shim rwd-skel-c" /><span className="shim rwd-skel-b" />
      </div>
      <p className="rwd-sub" role="status">One moment… checking your reward.</p>
    </div>
  );

  if (view.kind !== "coupon") {
    const text = {
      already: ["This card has already been scanned", "This QR code's coupon has already been claimed. If you scanned it earlier, please use the same phone and browser you used the first time."],
      invalid: ["This code is not valid", "The code looks incorrect. Please check the code printed on your card and try entering it manually on the shop page."],
      redeemed: ["This coupon has been used", "This card's coupon has already been applied to an order."],
      expired: ["This coupon has expired", "This coupon is no longer valid. Please visit the shop for new offers."],
      error: ["Something went wrong", "Please try again in a little while, or message us on WhatsApp."],
    }[view.kind];
    return (
      <div className="rwd-card">
        <p className="eyebrow">LOVE CANDLE</p>
        <h1>{text[0]}</h1>
        <p className="rwd-sub">{text[1]}</p>
        <Link className="btn btn-primary btn-block" href="/shop">Browse the shop</Link>
      </div>
    );
  }

  const c = view.coupon;
  return (
    <div className="rwd-card">
      <p className="eyebrow">LOVE CANDLE · Thank you!</p>
      <h1>{view.fresh ? "Your reward is here" : "Here is your coupon"}</h1>
      <p className="rwd-sub">You get this much off your next order:</p>
      <p className="rwd-value">₹{c.value} off</p>
      <p className="rwd-code" aria-label="Coupon code">{c.code}</p>
      <button type="button" className="link-btn" onClick={() => copy(c.code)}>{copied ? <><span className="tick-pop"><IconCheck width={15} height={15} /></span> Copied</> : "Copy code"}</button>
      <p className="rwd-meta">Minimum order ₹{c.minOrder} · Valid till {c.expiryLabel}</p>
      <a className="btn btn-primary btn-block" href={waLink(c.code)} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>
      <Link className="btn btn-block" href="/shop">Browse the shop first</Link>
      <form className="rwd-phone" onSubmit={savePhone}>
        <label htmlFor="rwd-phone">Your mobile number (optional)</label>
        <div className={"fld" + (phoneOk(phone) ? " ok" : "")}>
          <input id="rwd-phone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <span className="fld-tick" aria-hidden="true"><IconCheck strokeWidth={2.4} /></span>
        </div>
        <label className="rwd-consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>You may send me LOVE CANDLE offers and new scent updates on WhatsApp/SMS.</span>
        </label>
        <button type="submit" className={"btn btn-ink btn-block" + (saved ? " added" : "")} disabled={busy || !phone}>{busy ? <><span className="spin" aria-hidden="true" /> Saving…</> : saved ? <><span className="tick-pop"><IconCheck /></span> Saved</> : "Save my number"}</button>
        {phoneMsg && <p className={`msg ${phoneMsg.ok ? "ok" : "err"}`} role="status">{phoneMsg.text}</p>}
        <p className="rwd-meta" style={{ marginTop: 12 }}>Your coupon is yours even without a number. The number is only for offers, and you can ask us to delete it anytime on WhatsApp.</p>
      </form>
      <p className="rwd-meta" style={{ marginTop: 16 }}>{loyaltyConfig.brandName} · Light of love</p>
    </div>
  );
}
