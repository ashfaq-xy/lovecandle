"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "@/lib/products";
import { IconCheck } from "./Icons";

export interface PaidOrder {
  paymentId: string;
  orderId: string;
  subtotal: number;
  discount: number;
  paymentFee: number;
  total: number;
  coupon: string | null;
  couponRedeemed: boolean;
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
}

type Item = { id: string; q: number };

declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void }; }
}

let scriptPromise: Promise<boolean> | null = null;
function loadCheckout(): Promise<boolean> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => { scriptPromise = null; resolve(false); };
      document.body.appendChild(s);
    });
  }
  return scriptPromise;
}

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue. Please check your connection and try again." }));
}

export default function PayOnline({ items, onPaid }: { items: Item[]; onPaid: (p: PaidOrder) => void }) {
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ coupon: string; discount: number; total: number } | null>(null);
  const [quote, setQuote] = useState<{ subtotal: number; discount: number; paymentFee: number; total: number } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [shaking, setShaking] = useState(false);
  const itemsKey = items.map((i) => `${i.id}:${i.q}`).join(",");
  const appliedRef = useRef(applied);
  appliedRef.current = applied;

  const applyCoupon = useCallback(async (code: string, silent = false) => {
    if (!silent) setBusy("coupon");
    const j = await post("/api/payments/quote", { items, coupon: code });
    if (j.ok && j.coupon) {
      setApplied({ coupon: j.coupon, discount: j.discount, total: j.total });
      setQuote({ subtotal: j.subtotal, discount: j.discount, paymentFee: j.paymentFee, total: j.total });
      if (!silent) setMsg({ ok: true, text: `Coupon applied — ${money(j.discount)} off. Your total is ${money(j.total)}.` });
    } else {
      setApplied(null);
      if (!silent) { setMsg({ ok: false, text: j.message || "This coupon could not be applied." }); setShaking(false); requestAnimationFrame(() => setShaking(true)); }
      else setMsg({ ok: false, text: j.message || "The coupon no longer applies to this bag, so it was removed." });
    }
    if (!silent) setBusy("");
  }, [items]);

  // Keep the totals (including the online payment fee) in sync with the bag,
  // and re-check an applied coupon when the bag changes.
  useEffect(() => {
    if (appliedRef.current) { applyCoupon(appliedRef.current.coupon, true); return; }
    let live = true;
    post("/api/payments/quote", { items }).then((j) => {
      if (live && j.ok) setQuote({ subtotal: j.subtotal, discount: j.discount, paymentFee: j.paymentFee, total: j.total });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  const pay = async () => {
    setBusy("pay"); setMsg(null);
    const j = await post("/api/payments/create-order", { items, coupon: applied?.coupon });
    if (!j.ok) {
      setBusy("");
      setMsg({ ok: false, text: j.message || "Online payment could not be started. Please order on WhatsApp below." });
      return;
    }
    if (!(await loadCheckout()) || !window.Razorpay) {
      setBusy("");
      setMsg({ ok: false, text: "The payment window could not load. Please check your connection, or order on WhatsApp below." });
      return;
    }
    const rzp = new window.Razorpay({
      key: j.keyId,
      amount: j.amount,
      currency: j.currency,
      order_id: j.orderId,
      name: "LOVE CANDLE",
      description: "Candle order",
      theme: { color: "#B04F6E" },
      modal: { ondismiss: () => { setBusy(""); setMsg({ ok: false, text: "Payment was cancelled. You can try again, or order on WhatsApp below." }); } },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const v = await post("/api/payments/verify", { ...resp, items, coupon: applied?.coupon });
        setBusy("");
        if (v.ok) onPaid(v as PaidOrder);
        else setMsg({ ok: false, text: v.message || "We could not verify this payment. Please message us on WhatsApp with your payment ID." });
      },
    });
    rzp.on("payment.failed", () => {
      setBusy("");
      setMsg({ ok: false, text: "The payment did not go through. No money was taken — please try again, or order on WhatsApp below." });
    });
    rzp.open();
  };

  return (
    <div className="pay-box">
      <div className="pay-coupon">
        <label htmlFor="pay-coupon">Coupon code (optional)</label>
        <div className={"pay-coupon-row" + (shaking ? " shake" : "")} onAnimationEnd={() => setShaking(false)}>
          <div className={"fld" + (applied ? " ok" : "")}>
            <input
              id="pay-coupon"
              placeholder="LOVEXXXXXX"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              autoComplete="off"
              disabled={!!applied}
            />
            <span className="fld-tick" aria-hidden="true"><IconCheck strokeWidth={2.4} /></span>
          </div>
          {applied ? (
            <button type="button" className="btn btn-sm" onClick={() => {
              setApplied(null); setCouponInput(""); setMsg(null);
              post("/api/payments/quote", { items }).then((j) => { if (j.ok) setQuote({ subtotal: j.subtotal, discount: j.discount, paymentFee: j.paymentFee, total: j.total }); });
            }}>Remove</button>
          ) : (
            <button type="button" className="btn btn-sm" onClick={() => applyCoupon(couponInput.trim())} disabled={busy === "coupon" || !couponInput.trim()}>
              {busy === "coupon" ? <><span className="spin" aria-hidden="true" /> Checking…</> : "Apply"}
            </button>
          )}
        </div>
        {applied && <p className="pay-discount"><span className="tick-pop"><IconCheck width={14} height={14} /></span> Coupon {applied.coupon}: −{money(applied.discount)}</p>}
      </div>
      {quote && (
        <div className="pay-breakdown">
          <div className="pay-line"><span>Online payment fee (2%)</span><span>{money(quote.paymentFee)}</span></div>
          <div className="pay-line pay-total"><span>Total to pay</span><strong>{money(quote.total)}</strong></div>
          <p className="pay-note">The 2% fee applies only to online payment. Ordering on WhatsApp has no payment fee.</p>
        </div>
      )}
      <button type="button" className="btn btn-primary btn-block" onClick={pay} disabled={busy === "pay" || busy === "coupon"}>
        {busy === "pay" ? <><span className="spin" aria-hidden="true" /> Opening secure payment…</> : quote ? `Pay online · ${money(quote.total)}` : "Pay online"}
      </button>
      {msg && <p className={`msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</p>}
    </div>
  );
}
