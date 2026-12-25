"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "@/lib/products";
import { wa } from "@/data/config";
import { IconCheck } from "./Icons";
import { captureFunnel } from "./PostHogProvider";
import { deliveryEstimate, type DeliveryWindows } from "@/lib/round3-core";
import {
  validateCheckout, composeAddress, parseSavedCheckout, SAVED_ADDRESS_KEY,
  type CheckoutErrors, type CheckoutField,
} from "@/lib/checkout-core";

// Checkout form on its own /checkout page (Round 6). Delivery details +
// coupon are collected once and used for BOTH paths — pay online
// (Razorpay) and order on WhatsApp (saved server-side first, then a
// prefilled message with full details, discount and order number).
// Buyer is always collected; recipient fields appear only for gifts.

export interface PaidOrder {
  paymentId: string;
  orderId: string;
  orderNumber?: string;
  subtotal: number;
  discount: number;
  delivery: number;
  deliveryConfigured: boolean;
  total: number;
  coupon: string | null;
  couponRedeemed: boolean;
  giftWrapFee?: number;
  invoiceNo?: string | null;
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  customer?: {
    name: string; phone: string; address: string; pincode: string; giftNote?: string;
    buyerName?: string; buyerPhone?: string; email?: string; isGift?: boolean;
    recipientName?: string; recipientPhone?: string;
  };
}

interface Quote {
  subtotal: number; discount: number; delivery: number;
  deliveryConfigured: boolean; total: number;
  minimumOrder: number; minimumShortfall: number;
  giftWrapFee: number;
}
type Item = { id: string; q: number };

interface FormState {
  buyerName: string; buyerPhone: string; email: string;
  isGift: boolean; recipientName: string; recipientPhone: string; giftNote: string;
  house: string; street: string; landmark: string;
  city: string; state: string; pincode: string;
}
const EMPTY: FormState = {
  buyerName: "", buyerPhone: "", email: "",
  isGift: false, recipientName: "", recipientPhone: "", giftNote: "",
  house: "", street: "", landmark: "", city: "", state: "", pincode: "",
};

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

/** POST JSON; network failures resolve to a clear message instead of
 *  throwing, so checkout can never hang on "Opening secure payment…". */
async function post(url: string, body: unknown) {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const j = await r.json().catch(() => ({
      ok: false,
      message: "We could not read the server response. Please check your connection and try again.",
    }));
    return { ...j, status: r.status };
  } catch {
    return {
      ok: false,
      network: true,
      message: "Network issue — nothing was charged. Please check your connection and try again.",
    };
  }
}

const quoteOf = (j: Quote): Quote => ({
  subtotal: j.subtotal, discount: j.discount, delivery: j.delivery,
  deliveryConfigured: !!j.deliveryConfigured, total: j.total,
  minimumOrder: j.minimumOrder || 0, minimumShortfall: j.minimumShortfall || 0,
  giftWrapFee: j.giftWrapFee || 0,
});

export const PENDING_PAYMENT_KEY = "lc-pending-payment";

export default function CheckoutForm({
  items, payConfigured, unpricedCount, giftWrapFee = 0, windows = null, onPaid,
}: {
  items: Item[];
  payConfigured: boolean;
  unpricedCount: number;
  giftWrapFee?: number;
  windows?: DeliveryWindows | null;
  onPaid: (p: PaidOrder) => void;
}) {
  const [couponInput, setCouponInput] = useState("");
  const [applied, setApplied] = useState<{ coupon: string; discount: number; total: number } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [marketingConsent, setMarketingConsent] = useState(false); // unticked by default
  const [giftWrap, setGiftWrap] = useState(false);
  const giftWrapRef = useRef(false);
  giftWrapRef.current = giftWrap;
  const [saveAddress, setSaveAddress] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const [pinCheck, setPinCheck] = useState<{ state: "idle" | "checking" | "ok" | "invalid" | "unavailable"; label: string }>({ state: "idle", label: "" });
  // City/state values we auto-filled from the PIN, so a PIN change can
  // refresh them without overwriting something the customer typed.
  const autoFilled = useRef<{ city: string; state: string }>({ city: "", state: "" });
  const [fieldErrors, setFieldErrors] = useState<CheckoutErrors>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [recovery, setRecovery] = useState<{ paymentId: string; href: string } | null>(null);
  const [waLink, setWaLink] = useState<{ href: string; orderNumber: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [shaking, setShaking] = useState(false);
  const itemsKey = items.map((i) => `${i.id}:${i.q}`).join(",");
  const appliedRef = useRef(applied);
  appliedRef.current = applied;
  const canPayOnline = payConfigured && unpricedCount === 0;

  // Prefill from an address the customer chose to save on this device.
  useEffect(() => {
    try {
      const saved = parseSavedCheckout(localStorage.getItem(SAVED_ADDRESS_KEY));
      if (saved) {
        setHasSaved(true);
        setSaveAddress(true);
        autoFilled.current = { city: saved.city, state: saved.state };
        setForm((f) => ({
          ...f,
          buyerName: saved.buyerName, buyerPhone: saved.buyerPhone, email: saved.email,
          house: saved.house, street: saved.street, landmark: saved.landmark,
          city: saved.city, state: saved.state, pincode: saved.pincode,
        }));
      }
    } catch { /* storage unavailable */ }
  }, []);

  const persistAddressChoice = useCallback((f: FormState, save: boolean) => {
    try {
      if (save) {
        localStorage.setItem(SAVED_ADDRESS_KEY, JSON.stringify({
          v: 1, buyerName: f.buyerName, buyerPhone: f.buyerPhone, email: f.email,
          house: f.house, street: f.street, landmark: f.landmark,
          city: f.city, state: f.state, pincode: f.pincode,
        }));
        setHasSaved(true);
      } else {
        localStorage.removeItem(SAVED_ADDRESS_KEY);
        setHasSaved(false);
      }
    } catch { /* storage unavailable */ }
  }, []);

  const applyCoupon = useCallback(async (code: string, silent = false) => {
    if (!silent) setBusy("coupon");
    const j = await post("/api/payments/quote", { items, coupon: code, giftWrap: giftWrapRef.current });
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
    if (unpricedCount > 0) { setQuote(null); return; }
    if (appliedRef.current) { applyCoupon(appliedRef.current.coupon, true); return; }
    let live = true;
    post("/api/payments/quote", { items, giftWrap: giftWrapRef.current }).then((j) => {
      if (!live) return;
      if (j.ok) setQuote(quoteOf(j));
      else if (j.status === 429)
        setMsg({ ok: false, text: "Too many total checks just now. Please wait a minute, then reopen checkout to see the total — nothing has been charged." });
      else if (j.network)
        setMsg({ ok: false, text: "We could not load your total. Please check your connection and reopen checkout." });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, unpricedCount, giftWrap]);

  useEffect(() => {
    const pin = form.pincode.trim();
    if (!/^[1-9]\d{5}$/.test(pin)) { setPinCheck({ state: "idle", label: "" }); return; }
    setPinCheck({ state: "checking", label: "" });
    let live = true;
    const t = setTimeout(() => {
      fetch(`/api/pincode?pin=${pin}`, { signal: AbortSignal.timeout(8_000) }).then((r) => r.json()).then((j) => {
        if (!live) return;
        if (j.status === "ok") {
          // Label is district + state only (never the post-office name).
          setPinCheck({ state: "ok", label: j.label || "" });
          setForm((f) => {
            const next = { ...f };
            if (j.district && (!f.city || f.city === autoFilled.current.city)) next.city = j.district;
            if (j.state && (!f.state || f.state === autoFilled.current.state)) next.state = j.state;
            autoFilled.current = { city: next.city, state: next.state };
            return next;
          });
          setFieldErrors((e) => ({ ...e, city: undefined, state: undefined }));
        }
        else if (j.status === "invalid") setPinCheck({ state: "invalid", label: "" });
        else setPinCheck({ state: "unavailable", label: "" });
      }).catch(() => { if (live) setPinCheck({ state: "unavailable", label: "" }); });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [form.pincode]);

  const payload = () => ({ ...form, marketingConsent, giftWrap });

  /** Field-level validation (shared rules); focuses the first faulty field. */
  const validate = (): boolean => {
    const v = validateCheckout(payload());
    const errors: CheckoutErrors = { ...v.errors };
    if (!errors.pincode && pinCheck.state === "invalid")
      errors.pincode = "This PIN code does not look valid. Please check it.";
    else if (!errors.pincode && pinCheck.state === "checking")
      errors.pincode = "Checking your PIN code — one moment, please.";
    setFieldErrors(errors);
    const first = (Object.keys(errors) as CheckoutField[])[0];
    if (first) {
      document.getElementById(`pay-${first}`)?.focus();
      return false;
    }
    persistAddressChoice(form, saveAddress);
    return true;
  };

  const pay = async () => {
    if (!validate()) return;
    setBusy("pay"); setMsg(null); setRecovery(null);
    captureFunnel("checkout_started", { value: quote?.total ?? 0, item_count: items.reduce((a, i) => a + i.q, 0), currency: "INR" });
    const j = await post("/api/payments/create-order", { items, coupon: applied?.coupon, customer: payload() });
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
    try {
      localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ razorpayOrderId: j.orderId, itemsKey }));
    } catch { /* storage unavailable */ }
    const rzp = new window.Razorpay({
      key: j.keyId,
      amount: j.amount,
      currency: j.currency,
      order_id: j.orderId,
      name: "LOVE CANDLE",
      description: "Candle order",
      prefill: { name: form.buyerName, contact: form.buyerPhone, ...(form.email ? { email: form.email } : {}) },
      theme: { color: "#B04F6E" },
      modal: {
        ondismiss: () => {
          setBusy("");
          setMsg({ ok: false, text: "Payment was cancelled — nothing was charged. You can try again with the same coupon, or order on WhatsApp below." });
        },
      },
      handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const v = await post("/api/payments/verify", resp);
        setBusy("");
        if (v.ok) {
          captureFunnel("purchase_completed", { value: v.total ?? 0, item_count: items.reduce((a, i) => a + i.q, 0), currency: "INR" });
          try { localStorage.removeItem(PENDING_PAYMENT_KEY); } catch { /* ignore */ }
          onPaid(v as PaidOrder);
        } else {
          setMsg({
            ok: false,
            text: v.message || "We could not verify this payment yet. If money was deducted, it will be reconciled against your order — please message us with your payment ID.",
          });
          setRecovery({
            paymentId: resp.razorpay_payment_id,
            href: wa(
              `Hi LOVE CANDLE! I paid online but the confirmation did not complete.\nPayment ID: ${resp.razorpay_payment_id}\nName: ${form.buyerName}\nPhone: ${form.buyerPhone}\nPlease check my order.`
            ),
          });
        }
      },
    });
    rzp.on("payment.failed", () => {
      setBusy("");
      setMsg({
        ok: false,
        text: "The payment did not go through. If any amount was deducted, it will be reconciled or refunded by your bank — please try again with the same coupon, or order on WhatsApp below.",
      });
    });
    rzp.open();
  };

  const orderOnWhatsApp = async () => {
    if (!validate()) return;
    setBusy("whatsapp"); setMsg(null);
    const j = await post("/api/orders/whatsapp", {
      items,
      coupon: applied?.coupon || couponInput.trim() || undefined,
      customer: payload(),
    });
    setBusy("");
    const addressLine = `${composeAddress(form)} – ${form.pincode}`;
    const peopleLines =
      `\nBuyer: ${form.buyerName} (${form.buyerPhone})` +
      (form.email ? `\nEmail: ${form.email}` : "") +
      (form.isGift ? `\nRecipient: ${form.recipientName} (${form.recipientPhone})` : "") +
      `\nDelivery address: ${addressLine}` +
      (form.isGift && form.giftNote ? `\nGift note: ${form.giftNote}` : "");
    if (!j.ok) {
      // Saving failed (e.g. database hiccup): still hand the customer a
      // complete WhatsApp message so the order is never lost.
      const fallback =
        `Hi LOVE CANDLE! I'd like to order:\n${items.map((i) => `• ${i.id} × ${i.q}`).join("\n")}` +
        peopleLines +
        `\n\nPlease confirm availability, delivery charge and total.`;
      setWaLink({ href: wa(fallback), orderNumber: "" });
      setMsg({ ok: false, text: "We could not save the order on the website, but your details are ready below — tap to send them to us on WhatsApp." });
      return;
    }
    const lines = (j.lines as PaidOrder["lines"]).map(
      (l) => `• ${l.name} × ${l.qty}${l.lineTotal ? ` – ${money(l.lineTotal)}` : " – price to confirm"}`
    );
    const text =
      `Hi LOVE CANDLE! I'd like to order (Order ${j.orderNumber}):\n${lines.join("\n")}` +
      `\nSubtotal: ${money(j.subtotal)}` +
      (j.coupon ? `\nCoupon ${j.coupon}: −${money(j.discount)}` : "") +
      (j.giftWrapFee ? `\nGift wrap: ${money(j.giftWrapFee)}` : "") +
      `\nTotal before delivery: ${money(j.total)}` +
      peopleLines +
      `\n\nPlease confirm availability, delivery charge and total.`;
    const href = wa(text);
    setWaLink({ href, orderNumber: j.orderNumber });
    setMsg({ ok: true, text: `Order ${j.orderNumber} is saved. Tap below to send it to us on WhatsApp for confirmation.` });
    window.open(href, "_blank", "noopener");
  };

  const set = (key: keyof FormState) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((f) => ({ ...f, [key]: e.target.value }));
      if (key in fieldErrors) setFieldErrors((f) => ({ ...f, [key]: undefined }));
    },
  });
  const fieldError = (key: CheckoutField) =>
    fieldErrors[key] ? (
      <p id={`pay-${key}-error`} className="pay-field-error" role="alert">{fieldErrors[key]}</p>
    ) : null;
  const ariaFor = (key: CheckoutField) => ({
    "aria-invalid": fieldErrors[key] ? true : undefined,
    "aria-describedby": fieldErrors[key] ? `pay-${key}-error` : undefined,
  });

  const deliveryBlocked = canPayOnline && quote !== null && !quote.deliveryConfigured;

  return (
    <div className="pay-box checkout-form">
      <div className="pay-delivery">
        <p className="pay-delivery-t">Your details</p>
        <label htmlFor="pay-buyerName">Your full name</label>
        <input id="pay-buyerName" autoComplete="name" placeholder="Your name" {...ariaFor("buyerName")} {...set("buyerName")} />
        {fieldError("buyerName")}
        <label htmlFor="pay-buyerPhone">Your mobile number</label>
        <input id="pay-buyerPhone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number for order updates" {...ariaFor("buyerPhone")} {...set("buyerPhone")} />
        {fieldError("buyerPhone")}
        <label htmlFor="pay-email">Email for your receipt (optional)</label>
        <input id="pay-email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" {...ariaFor("email")} {...set("email")} />
        {fieldError("email")}

        <label className="pay-consent" htmlFor="pay-is-gift">
          <input id="pay-is-gift" type="checkbox" checked={form.isGift}
            onChange={(e) => setForm((f) => ({ ...f, isGift: e.target.checked }))} />
          <span>This is a gift for someone else.</span>
        </label>
        {form.isGift && (
          <>
            <label htmlFor="pay-recipientName">Recipient&apos;s full name</label>
            <input id="pay-recipientName" autoComplete="off" placeholder="Name of the person receiving the parcel" {...ariaFor("recipientName")} {...set("recipientName")} />
            {fieldError("recipientName")}
            <label htmlFor="pay-recipientPhone">Recipient&apos;s mobile number</label>
            <input id="pay-recipientPhone" inputMode="tel" autoComplete="off" placeholder="10-digit mobile number for delivery" {...ariaFor("recipientPhone")} {...set("recipientPhone")} />
            {fieldError("recipientPhone")}
            <label htmlFor="pay-gift-note">Gift note (optional)</label>
            <input id="pay-gift-note" maxLength={200} placeholder="A short message to include with the parcel" {...set("giftNote")} />
          </>
        )}

        <p className="pay-delivery-t pay-delivery-t2">Delivery address</p>
        <label htmlFor="pay-house">House / flat number and building name</label>
        <input id="pay-house" autoComplete="address-line1" placeholder="Flat 4B, Rose Apartments" {...ariaFor("house")} {...set("house")} />
        {fieldError("house")}
        <label htmlFor="pay-street">Street / area / colony</label>
        <input id="pay-street" autoComplete="address-line2" placeholder="MG Road, Indiranagar" {...ariaFor("street")} {...set("street")} />
        {fieldError("street")}
        <label htmlFor="pay-landmark">Landmark (optional)</label>
        <input id="pay-landmark" autoComplete="off" placeholder="Near the metro station — helps the delivery partner" {...ariaFor("landmark")} {...set("landmark")} />
        {fieldError("landmark")}
        <label htmlFor="pay-pincode">PIN code</label>
        <input id="pay-pincode" inputMode="numeric" autoComplete="postal-code" placeholder="6-digit PIN code" maxLength={6}
          aria-invalid={fieldErrors.pincode ? true : undefined}
          aria-describedby={fieldErrors.pincode ? "pay-pincode-error" : "pay-pin-status"} {...set("pincode")} />
        {fieldError("pincode")}
        <p id="pay-pin-status" className={`pay-pin-status ${pinCheck.state}`} role="status" aria-live="polite">
          {pinCheck.state === "checking" && "Checking PIN code…"}
          {pinCheck.state === "ok" && pinCheck.label}
          {pinCheck.state === "invalid" && !fieldErrors.pincode && "Please enter a valid PIN code."}
        </p>
        <div className="pay-city-state">
          <div>
            <label htmlFor="pay-city">City</label>
            <input id="pay-city" autoComplete="address-level2" placeholder="City" {...ariaFor("city")} {...set("city")} />
            {fieldError("city")}
          </div>
          <div>
            <label htmlFor="pay-state">State</label>
            <input id="pay-state" autoComplete="address-level1" placeholder="State" {...ariaFor("state")} {...set("state")} />
            {fieldError("state")}
          </div>
        </div>

        {giftWrapFee > 0 && (
          <label className="pay-consent" htmlFor="pay-gift-wrap">
            <input id="pay-gift-wrap" type="checkbox" checked={giftWrap}
              onChange={(e) => setGiftWrap(e.target.checked)} />
            <span>Add gift wrap for {money(giftWrapFee)}.</span>
          </label>
        )}
        {windows && (
          <p className="pay-note" role="status">
            Estimated delivery: {deliveryEstimate(windows).label} from confirmation
            (around {deliveryEstimate(windows).dateLabel})
            {pinCheck.state === "ok" && pinCheck.label ? ` to ${pinCheck.label}` : ""}.
            We share tracking once your parcel is dispatched.
          </p>
        )}
        <label className="pay-consent" htmlFor="pay-save-address">
          <input id="pay-save-address" type="checkbox" checked={saveAddress}
            onChange={(e) => {
              setSaveAddress(e.target.checked);
              if (!e.target.checked) persistAddressChoice(form, false);
            }} />
          <span>Save this address on this device for next time. It stays on your phone or computer only — we do not store it separately.</span>
        </label>
        {hasSaved && (
          <button type="button" className="link-btn" onClick={() => { persistAddressChoice(form, false); setSaveAddress(false); }}>
            Remove saved address from this device
          </button>
        )}
        <p className="pay-consent-note">
          We use your name, mobile number and address only to confirm and deliver this order
          and share delivery updates. See our <a href="/privacy">privacy policy</a>.
        </p>
        <label className="pay-consent" htmlFor="pay-marketing">
          <input id="pay-marketing" type="checkbox" checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)} />
          <span>Optional: send me new scent and offer updates on WhatsApp or email. Leave unticked if you prefer not to.</span>
        </label>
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
              post("/api/payments/quote", { items, giftWrap: giftWrapRef.current }).then((j) => { if (j.ok) setQuote(quoteOf(j)); });
            }}>Remove</button>
          ) : (
            <button type="button" className="btn btn-sm" onClick={() => applyCoupon(couponInput.trim())} disabled={busy === "coupon" || !couponInput.trim() || unpricedCount > 0}>
              {busy === "coupon" ? <><span className="spin" aria-hidden="true" /> Checking…</> : "Apply"}
            </button>
          )}
        </div>
        {applied && <p className="pay-discount"><span className="tick-pop"><IconCheck width={14} height={14} /></span> Coupon {applied.coupon}: −{money(applied.discount)}</p>}
      </div>
      {quote && (
        <div className="pay-breakdown">
          <div className="pay-line"><span>Items</span><span>{money(quote.subtotal)}</span></div>
          {quote.discount > 0 && <div className="pay-line"><span>Coupon discount</span><span>−{money(quote.discount)}</span></div>}
          {quote.giftWrapFee > 0 && <div className="pay-line"><span>Gift wrap</span><span>{money(quote.giftWrapFee)}</span></div>}
          <div className="pay-line">
            <span>Delivery</span>
            <span>{quote.deliveryConfigured ? (quote.delivery > 0 ? money(quote.delivery) : "Free") : "Confirmed on WhatsApp"}</span>
          </div>
          <div className="pay-line pay-total"><span>{quote.deliveryConfigured ? "Total to pay" : "Total before delivery"}</span><strong>{money(quote.total)}</strong></div>
          <p className="pay-note">All prices include GST. No extra payment fee.</p>
          <p className="pay-note">
            {quote.deliveryConfigured
              ? "Delivery is included in the total above — the total you see is what you pay."
              : "Online payment opens once delivery charges are set. Order on WhatsApp and we will confirm the total, including delivery, before dispatch."}
          </p>
          {quote.minimumShortfall > 0 && (
            <p className="pay-note" role="status">
              Online orders need a minimum of {money(quote.minimumOrder)} — add {money(quote.minimumShortfall)} more to pay online, or order on WhatsApp below.
            </p>
          )}
        </div>
      )}
      {canPayOnline && (
        <button type="button" className="btn btn-primary btn-block" onClick={pay}
          disabled={busy === "pay" || busy === "coupon" || busy === "whatsapp" || deliveryBlocked || (quote?.minimumShortfall ?? 0) > 0}>
          {busy === "pay" ? <><span className="spin" aria-hidden="true" /> Opening secure payment…</> : quote && quote.deliveryConfigured ? `Pay online · ${money(quote.total)}` : "Pay online"}
        </button>
      )}
      <button type="button" className={`btn ${canPayOnline && !deliveryBlocked ? "btn-ink" : "btn-primary"} btn-block`}
        onClick={orderOnWhatsApp} disabled={busy === "whatsapp" || busy === "pay"}>
        {busy === "whatsapp" ? <><span className="spin" aria-hidden="true" /> Saving your order…</> : "Order on WhatsApp"}
      </button>
      {waLink && (
        <a className="btn btn-primary btn-block" href={waLink.href} target="_blank" rel="noopener noreferrer">
          Send {waLink.orderNumber ? `order ${waLink.orderNumber}` : "my order"} on WhatsApp
        </a>
      )}
      {recovery && (
        <div className="pay-recovery" role="alert">
          <p>Payment ID: {recovery.paymentId}</p>
          <a className="btn btn-ink btn-block" href={recovery.href} target="_blank" rel="noopener noreferrer">
            Message us on WhatsApp with this payment ID
          </a>
        </div>
      )}
      {msg && <p id="pay-msg" className={`msg ${msg.ok ? "ok" : "err"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
    </div>
  );
}
