"use client";
import { useState } from "react";

// Notify-me for out-of-stock candles: phone + explicit WhatsApp
// consent. The number is used only for the back-in-stock message.
export default function NotifyMe({ productId, productName }: { productId: string; productName: string }) {
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, phone: phone.trim(), consent }),
        signal: AbortSignal.timeout(15_000),
      });
      const j = await r.json().catch(() => null);
      setMsg(j?.ok
        ? { ok: true, text: j.message }
        : { ok: false, text: j?.message || "Could not save your number just now. Please try again." });
    } catch {
      setMsg({ ok: false, text: "Network issue. Please check your connection and try again." });
    } finally { setBusy(false); }
  };

  return (
    <form noValidate onSubmit={submit} className="notify-me" aria-label={`Notify me when ${productName} is back`}>
      <h2>Out of stock right now</h2>
      <p>Leave your mobile number and we will message you on WhatsApp when {productName} is back.</p>
      <label htmlFor={`notify-phone-${productId}`}>Mobile number</label>
      <input id={`notify-phone-${productId}`} inputMode="tel" autoComplete="tel"
        placeholder="10-digit mobile number" value={phone}
        onChange={(e) => setPhone(e.target.value)} />
      <label className="notify-consent">
        <input type="checkbox" checked={consent}
          onChange={(e) => setConsent(e.target.checked)} />
        <span>Yes, message me on WhatsApp when this candle is back in stock. My number will
          be used only for this message, as described in the <a href="/privacy">privacy notice</a>.</span>
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Notify me"}
      </button>
      {msg && <p className={msg.ok ? "msg ok" : "msg err"} role="status">{msg.text}</p>}
    </form>
  );
}
