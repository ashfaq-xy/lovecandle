"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { waLink, loyaltyConfig } from "@/lib/loyalty/config";

type View =
  | { kind: "loading" }
  | { kind: "coupon"; coupon: { code: string; value: number; minOrder: number; expiryLabel: string }; fresh: boolean }
  | { kind: "already" | "invalid" | "redeemed" | "expired" | "error" };

export default function RewardClient({ code }: { code: string }) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/reward/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) })
      .then((r) => r.json())
      .then((j) => setView(j.ok ? j.view : { kind: "error" }))
      .catch(() => setView({ kind: "error" }));
  }, [code]);

  const copy = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  }, []);

  const savePhone = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setPhoneMsg(null);
    try {
      const r = await fetch("/api/reward/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, phone, consent }) });
      const j = await r.json();
      setPhoneMsg(j.ok ? { ok: true, text: "Dhanyavaad! Number save ho gaya." } : { ok: false, text: j.message || "Save nahi ho paya." });
    } catch { setPhoneMsg({ ok: false, text: "Network issue hai, dobara try karo." }); }
    setBusy(false);
  };

  if (view.kind === "loading") return <div className="rwd-card"><p className="rwd-sub">Ek second… aapka reward check ho raha hai.</p></div>;

  if (view.kind !== "coupon") {
    const text = {
      already: ["Ye card pehle hi scan ho chuka hai", "Is QR ka coupon pehle hi kisi ko mil chuka hai. Agar aapne hi scan kiya tha, to wahi phone/browser use karo jisse pehle scan kiya tha."],
      invalid: ["Ye code sahi nahi hai", "Code galat lag raha hai. Card par likha code dobara check karke shop page se manually daal kar dekho."],
      redeemed: ["Coupon use ho chuka hai", "Is card ka coupon pehle hi order me lag chuka hai."],
      expired: ["Coupon ki date khatam ho gayi", "Is coupon ki validity khatam ho gayi hai. Naye offers ke liye shop dekho."],
      error: ["Kuch gadbad ho gayi", "Thodi der baad dobara try karo, ya hume WhatsApp par message karo."],
    }[view.kind];
    return (
      <div className="rwd-card">
        <p className="eyebrow">LOVE CANDLE</p>
        <h1>{text[0]}</h1>
        <p className="rwd-sub">{text[1]}</p>
        <Link className="btn btn-primary btn-block" href="/shop">Shop dekho</Link>
      </div>
    );
  }

  const c = view.coupon;
  return (
    <div className="rwd-card">
      <p className="eyebrow">LOVE CANDLE · Thank you!</p>
      <h1>{view.fresh ? "Aapka reward mil gaya" : "Aapka coupon yahi hai"}</h1>
      <p className="rwd-sub">Agle order par itna off milega:</p>
      <p className="rwd-value">₹{c.value} off</p>
      <p className="rwd-code" aria-label="Coupon code">{c.code}</p>
      <button type="button" className="link-btn" onClick={() => copy(c.code)}>{copied ? "Copy ho gaya ✓" : "Code copy karo"}</button>
      <p className="rwd-meta">Minimum order ₹{c.minOrder} · Valid till {c.expiryLabel}</p>
      <a className="btn btn-primary btn-block" href={waLink(c.code)} target="_blank" rel="noopener noreferrer">WhatsApp par order karo</a>
      <Link className="btn btn-block" href="/shop">Pehle shop dekho</Link>
      <form className="rwd-phone" onSubmit={savePhone}>
        <label htmlFor="rwd-phone">Apna mobile number (optional)</label>
        <input id="rwd-phone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <label className="rwd-consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>Mujhe LOVE CANDLE ke offers aur naye scents ki jaankari WhatsApp/SMS par bhej sakte hain.</span>
        </label>
        <button type="submit" className="btn btn-ink btn-block" disabled={busy || !phone}>{busy ? "Save ho raha hai…" : "Number save karo"}</button>
        {phoneMsg && <p className={`msg ${phoneMsg.ok ? "ok" : "err"}`} role="status">{phoneMsg.text}</p>}
        <p className="rwd-meta" style={{ marginTop: 12 }}>Coupon bina number diye bhi milega. Number sirf offers ke liye hai, kabhi bhi delete karwa sakte ho — WhatsApp par bol dena.</p>
      </form>
      <p className="rwd-meta" style={{ marginTop: 16 }}>{loyaltyConfig.brandName} · Light of love</p>
    </div>
  );
}
