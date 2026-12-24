"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "@/lib/products";
import { IconCheck } from "./Icons";

export interface PaidOrder {
  paymentId: string;
  orderId: string;
  subtotal: number;
  discount: number;
  delivery: number;
  deliveryConfigured: boolean;
  total: number;
  coupon: string | null;
  couponRedeemed: boolean;
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  customer?: { name: string; phone: string; address: string; pincode: string };
}

interface Quote { subtotal: number; discount: number; delivery: number; deliveryConfigured: boolean; total: number; }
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

const quoteOf = (j: Quote): Quote => ({
  subtotal: j.subtotal, discount: j.discount, delivery: j.delivery,
  deliveryConfigured: !!j.deliveryConfigured, total: j.total,
});

export default function PayOnline({ items, onPaid }: { items: Item[]; onPaid: (p: PaidOrder) => void }) {
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ coupon: string; discount: number; total: number } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [customer, setCustomer] = useState({ name: "", phone: "", address: "", pincode: "" });
  const [pinCheck, setPinCheck] = useState<{ state: "idle" | "checking" | "ok" | "invalid" | "unavailable"; label: string }>({ state: "idle", label: "" });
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
      setQuote(quoteOf(j));
      if (!silent) setMsg({ ok: true, text: `Coupon applied — ${money(j.discount)} off. Your total is ${money(j.total)}.` });
    } else {
      setApplied(null);
      if (!silent) { setMsg({ ok: false, text: j.message || "This coupon could not be applied." }); setShaking(false); requestAnimationFrame(() => setShaking(true)); }
      else setMsg({ ok: false, text: j.message || "The coupon no longer applies to this bag, so it was removed." });
    }
    if (!silent) setBusy("");
  }, [items]);

  useEffect(() => {
    if (appliedRef.current) { applyCoupon(appliedRef.current.coupon, true); return; }
    let live = true;
    post("/api/payments/quote", { items }).then((j) => {
      if (live && j.ok) setQuote(quoteOf(j));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  // Verify the PIN code as soon as 6 digits are typed and show where
  // it belongs (area, district, state). A PIN the lookup says does not
  // exist blocks payment; a lookup outage does not.
  useEffect(() => {
    const pin = customer.pincode.trim();
    if (!/^[1-9]\d{5}$/.test(pin)) { setPinCheck({ state: "idle", label: "" }); return; }
    setPinCheck({ state: "checking", label: "" });
    let live = true;
    const t = setTimeout(() => {
      fetch(`/api/pincode?pin=${pin}`).then((r) => r.json()).then((j) => {
        if (!live) return;
        if (j.status === "ok") setPinCheck({ state: "ok", label: j.label || "" });
        else if (j.status === "invalid") setPinCheck({ state: "invalid", label: "" });
        else setPinCheck({ state: "unavailable", label: "" });
      }).catch(() => { if (live) setPinCheck({ state: "unavailable", label: "" }); });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [customer.pincode]);

  const customerError = (): string | null => {
    if (customer.name.trim().length < 2) return "Please enter your full name for delivery.";
    if (!/^[6-9]\d{9}$/.test(customer.phone.replace(/[\s-]/g, "").replace(/^\+91/, ""))) return "Please enter a valid 10-digit mobile number.";
    if (customer.address.trim().length < 10) return "Please enter your full delivery address.";
    if (!/^[1-9]\d{5}$/.test(customer.pincode.trim())) return "Please enter a valid 6-digit PIN code.";
    if (pinCheck.state === "invalid") return "Please enter a valid PIN code.";
    if (pinCheck.state === "checking") return "Checking your PIN code — one moment, please.";
    return null;
  };

  const pay = async () => {
    const err = customerError();
    if (err) { setMsg({ ok: false, text: err }); return; }
    setBusy("pay"); setMsg(null);
    const j = await post("/api/payments/create-order", { items, coupon: applied?.coupon, customer });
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
      prefill: { name: customer.name, contact: customer.phone },
      theme: { color: "#B04F6E" },
      modal: { ondismiss: () => { setBusy(""); setMsg({ ok: false, text: "Payment was cancelled. You can try again, or order on WhatsApp below." }); } },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const v = await post("/api/payments/verify", resp);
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

  const field = (key: keyof typeof customer) => ({
    value: customer[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setCustomer((c) => ({ ...c, [key]: e.target.value })),
  });

  return (
    <div className="pay-box">
      <div className="pay-delivery">
        <p className="pay-delivery-t">Delivery details</p>
        <label htmlFor="pay-name">Full name</label>
        <input id="pay-name" autoComplete="name" placeholder="Your name" {...field("name")} />
        <label htmlFor="pay-phone">Mobile number</label>
        <input id="pay-phone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" {...field("phone")} />
        <label htmlFor="pay-address">Delivery address</label>
        <textarea id="pay-address" autoComplete="street-address" rows={2} placeholder="House / flat, street, area, city, state" {...field("address")} />
        <label htmlFor="pay-pincode">PIN code</label>
        <input id="pay-pincode" inputMode="numeric" autoComplete="postal-code" placeholder="6-digit PIN code" maxLength={6} aria-describedby="pay-pin-status" {...field("pincode")} />
        <p id="pay-pin-status" className={`pay-pin-status ${pinCheck.state}`} role="status" aria-live="polite">
          {pinCheck.state === "checking" && "Checking PIN code…"}
          {pinCheck.state === "ok" && pinCheck.label}
          {pinCheck.state === "invalid" && "Please enter a valid PIN code."}
        </p>
      </div>
      <div className="pay-coupon">
        <label htmlFor="pay-coupon">Coupon code (optional)</label>
        <div className={"pay-coupon-row" + (shaking ? " shake" : "")} onAnimationEnd={() => setShaking(false)}>
          <div className={"fld" + (applied ? " ok" : "")}>
            <input
              id="pay-coupon"
              placeholder="LOVEXXXXXXXXXX"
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
              post("/api/payments/quote", { items }).then((j) => { if (j.ok) setQuote(quoteOf(j)); });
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
          <div className="pay-line"><span>Subtotal</span><span>{money(quote.subtotal)}</span></div>
          {quote.discount > 0 && <div className="pay-line"><span>Coupon discount</span><span>−{money(quote.discount)}</span></div>}
          <div className="pay-line">
            <span>Delivery</span>
            <span>{quote.deliveryConfigured ? (quote.delivery > 0 ? money(quote.delivery) : "Free") : "Confirmed on WhatsApp"}</span>
          </div>
          <div className="pay-line pay-total"><span>Total to pay</span><strong>{money(quote.total)}</strong></div>
          <p className="pay-note">
            {quote.deliveryConfigured
              ? "Delivery is included in the total above. No extra payment fee."
              : "Delivery charges are confirmed with you on WhatsApp before dispatch. No extra payment fee."}
          </p>
        </div>
      )}
      <button type="button" className="btn btn-primary btn-block" onClick={pay} disabled={busy === "pay" || busy === "coupon"}>
        {busy === "pay" ? <><span className="spin" aria-hidden="true" /> Opening secure payment…</> : quote ? `Pay online · ${money(quote.total)}` : "Pay online"}
      </button>
      {msg && <p className={`msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</p>}
    </div>
  );
}
