"use client";
import { useRef, useState } from "react";
import { site, wa } from "@/data/config";
import { occasions } from "@/data/content";
import { IconCheck } from "./Icons";

const ok = (v: string) => /^\S+@\S+\.\S+$/.test(v);
type M = { t: string; e: boolean } | null;
const Msg = ({ m }: { m: M }) => <div aria-live="polite">{m && <div className={"msg " + (m.e ? "err" : "ok")} role={m.e ? "alert" : undefined}>{m.t}</div>}</div>;

/** Field wrapper with an inline tick that appears as soon as the value is valid. */
function Fld({ valid, area = false, sel = false, children }: { valid: boolean; area?: boolean; sel?: boolean; children: React.ReactNode }) {
  return (
    <div className={"fld" + (valid ? " ok" : "") + (area ? " fld-area" : "") + (sel ? " fld-sel" : "")}>
      {children}
      <span className="fld-tick" aria-hidden="true"><IconCheck strokeWidth={2.4} /></span>
    </div>
  );
}

/** Send-button state: idle → spinner → tick, then back to idle. */
function useSendTick() {
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const run = () => {
    setPhase("sending");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setPhase("sent");
      timer.current = setTimeout(() => setPhase("idle"), 2400);
    }, 320);
  };
  return { phase, run };
}

function SendLabel({ phase, idle, sent }: { phase: "idle" | "sending" | "sent"; idle: string; sent: string }) {
  if (phase === "sending") return <><span className="spin" aria-hidden="true" /> Sending…</>;
  if (phase === "sent") return <><span className="tick-pop"><IconCheck /></span> {sent}</>;
  return <>{idle}</>;
}

/** Gentle shake on invalid submit. */
function useShake() {
  const [shaking, setShaking] = useState(false);
  const shake = () => { setShaking(false); requestAnimationFrame(() => setShaking(true)); };
  return { shaking, shake, stop: () => setShaking(false) };
}

export function ContactForm() {
  const [m, setM] = useState<M>(null);
  const [waHref, setWaHref] = useState<string | null>(null);
  const [n, setN] = useState("");
  const [em, setEm] = useState("");
  const [msg, setMsg] = useState("");
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} onSubmit={async e => {
      e.preventDefault();
      const name = n.trim(), email = em.trim(), message = msg.trim();
      if (!name || (email && !ok(email)) || message.length < 5) { setM({ t: "Please enter your name and a message. Email is optional — if you add one, please check it looks right.", e: true }); shake(); return; }
      // Every message gets a complaint/enquiry ticket number first, so it
      // can be tracked (acknowledged within 48 hours, redressed within
      // one month). If the ticket service is unreachable the message
      // still goes through on WhatsApp.
      let ticket = "";
      try {
        const r = await fetch("/api/contact-ticket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, message }), signal: AbortSignal.timeout(15_000) });
        const j = await r.json().catch(() => null);
        if (j?.ok && j.ticket) ticket = j.ticket;
      } catch { /* ticket is best-effort; WhatsApp message still sends */ }
      const href = wa(`Hi LOVE CANDLE, I’m ${name}${email ? ` (${email})` : ""}.${ticket ? `\nTicket: ${ticket}` : ""}\n${message}`);
      setWaHref(href);
      setM({ t: ticket
        ? `Thank you — your ticket number is ${ticket}. We acknowledge complaints within 48 hours and aim to redress them within one month. If WhatsApp did not open, tap the link below.`
        : "Thank you. If WhatsApp did not open, tap the link below to send your message.", e: false });
      window.open(href, "_blank", "noopener");
      run();
    }}>
      <label htmlFor="n">Name</label>
      <Fld valid={n.trim().length > 0}><input id="n" aria-invalid={m?.e && !n.trim() ? true : undefined} name="n" autoComplete="name" value={n} onChange={e => setN(e.target.value)} /></Fld>
      <label htmlFor="e">Email <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <Fld valid={ok(em.trim())}><input id="e" aria-invalid={m?.e && !ok(em.trim()) ? true : undefined} name="e" type="email" autoComplete="email" value={em} onChange={e => setEm(e.target.value)} /></Fld>
      <label htmlFor="m">Message</label>
      <Fld valid={msg.trim().length >= 5} area><textarea id="m" aria-invalid={m?.e && msg.trim().length < 5 ? true : undefined} name="m" rows={5} value={msg} onChange={e => setMsg(e.target.value)} /></Fld>
      <button className={"btn btn-primary" + (phase === "sent" ? " added" : "")} style={{ marginTop: 22 }} disabled={phase !== "idle"}>
        <SendLabel phase={phase} idle="Send via WhatsApp" sent="Opening WhatsApp" />
      </button>
      <Msg m={m} />
      {waHref && <p><a href={waHref} target="_blank" rel="noopener noreferrer">Open WhatsApp with my message</a></p>}
    </form>
  );
}

export function Newsletter() {
  const [m, setM] = useState<M>(null);
  const [v, setV] = useState("");
  const [consent, setConsent] = useState(false); // unticked by default
  const inFlight = useRef(false);
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <>
      <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} style={{ marginTop: 4 }} onSubmit={async e => {
        e.preventDefault();
        const email = v.trim();
        if (!ok(email)) { setM({ t: "Please enter a valid email address.", e: true }); shake(); return; }
        if (!consent) { setM({ t: "Please tick the box to confirm you would like our newsletter emails.", e: true }); shake(); return; }
        if (inFlight.current) return;
        inFlight.current = true;
        run();
        try {
          const r = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, marketingConsent: consent }), signal: AbortSignal.timeout(15_000) });
          const j = await r.json().catch(() => null);
          if (j?.ok) { setM({ t: j.already ? "You are already on the list. Thank you!" : "Thank you! You are on the list for new scents and offers.", e: false }); setV(""); }
          else setM({ t: j?.message || "Could not save your signup. Please try again.", e: true });
        } catch { setM({ t: "Network issue. Please try again.", e: true }); }
        finally { inFlight.current = false; }
      }}>
        <Fld valid={ok(v.trim())}><input name="email" aria-invalid={m?.e && !ok(v.trim()) ? true : undefined} type="email" placeholder="Your email" aria-label="Email address" autoComplete="email" value={v} onChange={e => setV(e.target.value)} /></Fld>
        <button className={"btn btn-ink" + (phase === "sent" ? " added" : "")} disabled={phase !== "idle"}>
          <SendLabel phase={phase} idle="Subscribe" sent="Subscribed" />
        </button>
        <label className="pay-consent" htmlFor="newsletter-consent">
          <input id="newsletter-consent" type="checkbox" checked={consent}
            onChange={e => setConsent(e.target.checked)} />
          <span>Yes, email me new scent and offer updates. I can unsubscribe any time.</span>
        </label>
      </form>
      <Msg m={m} />
      <p className="note">One email now and then about new scents and offers. Unsubscribe any time by replying or messaging us — see our <a href="/privacy">privacy policy</a>.</p>
    </>
  );
}

/** Gift enquiry: builds a prefilled WhatsApp message. */
export function GiftForm() {
  const [m, setM] = useState<M>(null);
  const [waHref, setWaHref] = useState<string | null>(null);
  const [occ, setOcc] = useState("");
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const who = String(f.get("who")).trim(), budget = String(f.get("budget")).trim(), note = String(f.get("note")).trim();
      const qty = String(f.get("qty") || "").trim(), date = String(f.get("date") || "").trim(), city = String(f.get("city") || "").trim();
      if (!occ) { setM({ t: "Please choose an occasion.", e: true }); shake(); return; }
      const href = wa(`Hi LOVE CANDLE! I'd like help with ${/^[aeiou]/i.test(occ) ? "an" : "a"} ${occ.toLowerCase()} gift.${who ? `\nIt's for: ${who}` : ""}${qty ? `\nQuantity: ${qty}` : ""}${date ? `\nNeeded by: ${date}` : ""}${city ? `\nDelivery city: ${city}` : ""}${budget ? `\nBudget: ${budget}` : ""}${note ? `\nNotes: ${note}` : ""}`);
      setWaHref(href);
      setM({ t: "Thank you. If WhatsApp did not open, tap the link below to send your enquiry.", e: false });
      window.open(href, "_blank", "noopener");
      run();
    }}>
      <label htmlFor="occ">Occasion</label>
      <Fld valid={!!occ} sel><select id="occ" aria-invalid={m?.e && !occ ? true : undefined} name="occ" value={occ} onChange={e => setOcc(e.target.value)}><option value="" disabled>Choose an occasion</option>{occasions.map(o => <option key={o.name}>{o.name}</option>)}<option>Something else</option></select></Fld>
      <label htmlFor="who">Who is it for? <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="who" name="who" placeholder="A friend, my sister, a new neighbour…" />
      <label htmlFor="budget">Budget <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="budget" name="budget" placeholder="For example ₹1,500" />
      <label htmlFor="qty">How many candles? <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="qty" name="qty" inputMode="numeric" placeholder="For example 25" />
      <label htmlFor="date">Needed by <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="date" name="date" type="date" />
      <label htmlFor="city">Delivery city <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="city" name="city" placeholder="For example Delhi" />
      <label htmlFor="note">Anything else? <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <textarea id="note" name="note" rows={3} />
      <button className={"btn btn-primary" + (phase === "sent" ? " added" : "")} style={{ marginTop: 22 }} disabled={phase !== "idle"}>
        <SendLabel phase={phase} idle="Enquire on WhatsApp" sent="Opening WhatsApp" />
      </button>
      <Msg m={m} />
      {waHref && <p><a href={waHref} target="_blank" rel="noopener noreferrer">Open WhatsApp with my enquiry</a></p>}
    </form>
  );
}
