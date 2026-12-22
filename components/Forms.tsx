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
  const timer = useRef<ReturnType<typeof setTimeout>>();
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
  const [n, setN] = useState("");
  const [em, setEm] = useState("");
  const [msg, setMsg] = useState("");
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} onSubmit={e => {
      e.preventDefault();
      const name = n.trim(), email = em.trim(), message = msg.trim();
      if (!name || !ok(email) || message.length < 5) { setM({ t: "Please enter your name, a valid email and a message.", e: true }); shake(); return; }
      setM({ t: "Thank you. WhatsApp is opening with your message ready to send.", e: false });
      window.open(wa(`Hi LOVE CANDLE, I’m ${name} (${email}).\n${message}`), "_blank", "noopener");
      run();
    }}>
      <label htmlFor="n">Name</label>
      <Fld valid={n.trim().length > 0}><input id="n" name="n" autoComplete="name" value={n} onChange={e => setN(e.target.value)} /></Fld>
      <label htmlFor="e">Email</label>
      <Fld valid={ok(em.trim())}><input id="e" name="e" type="email" autoComplete="email" value={em} onChange={e => setEm(e.target.value)} /></Fld>
      <label htmlFor="m">Message</label>
      <Fld valid={msg.trim().length >= 5} area><textarea id="m" name="m" rows={5} value={msg} onChange={e => setMsg(e.target.value)} /></Fld>
      <button className={"btn btn-primary" + (phase === "sent" ? " added" : "")} style={{ marginTop: 22 }}>
        <SendLabel phase={phase} idle="Send via WhatsApp" sent="Opening WhatsApp" />
      </button>
      <Msg m={m} />
    </form>
  );
}

export function Newsletter() {
  const [m, setM] = useState<M>(null);
  const [v, setV] = useState("");
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <>
      <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} style={{ marginTop: 4 }} onSubmit={async e => {
        e.preventDefault();
        const email = v.trim();
        if (!ok(email)) { setM({ t: "Please enter a valid email address.", e: true }); shake(); return; }
        run();
        try {
          const r = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
          const j = await r.json().catch(() => null);
          if (j?.ok) { setM({ t: j.already ? "You are already on the list. Thank you!" : "Thank you! You are on the list for new scents and offers.", e: false }); setV(""); }
          else setM({ t: j?.message || "Could not save your signup. Please try again.", e: true });
        } catch { setM({ t: "Network issue. Please try again.", e: true }); }
      }}>
        <Fld valid={ok(v.trim())}><input name="email" type="email" placeholder="Your email" aria-label="Email address" autoComplete="email" value={v} onChange={e => setV(e.target.value)} /></Fld>
        <button className={"btn btn-ink" + (phase === "sent" ? " added" : "")}>
          <SendLabel phase={phase} idle="Subscribe" sent="Subscribed" />
        </button>
      </form>
      <Msg m={m} />
    </>
  );
}

/** Gift enquiry: builds a prefilled WhatsApp message. */
export function GiftForm() {
  const [m, setM] = useState<M>(null);
  const [occ, setOcc] = useState("");
  const { phase, run } = useSendTick();
  const { shaking, shake, stop } = useShake();
  return (
    <form noValidate className={shaking ? "shake" : undefined} onAnimationEnd={stop} onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const who = String(f.get("who")).trim(), budget = String(f.get("budget")).trim(), note = String(f.get("note")).trim();
      if (!occ) { setM({ t: "Please choose an occasion.", e: true }); shake(); return; }
      setM({ t: "Thank you. WhatsApp is opening with your enquiry ready to send.", e: false });
      window.open(wa(`Hi LOVE CANDLE! I'd like help with a ${occ.toLowerCase()} gift.${who ? `\nIt's for: ${who}` : ""}${budget ? `\nBudget: ${budget}` : ""}${note ? `\nNotes: ${note}` : ""}`), "_blank", "noopener");
      run();
    }}>
      <label htmlFor="occ">Occasion</label>
      <Fld valid={!!occ} sel><select id="occ" name="occ" value={occ} onChange={e => setOcc(e.target.value)}><option value="" disabled>Choose an occasion</option>{occasions.map(o => <option key={o.name}>{o.name}</option>)}<option>Something else</option></select></Fld>
      <label htmlFor="who">Who is it for? <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="who" name="who" placeholder="A friend, my sister, a new neighbour…" />
      <label htmlFor="budget">Budget <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <input id="budget" name="budget" placeholder="For example ₹1,500" />
      <label htmlFor="note">Anything else? <span style={{ color: "var(--soft)", fontWeight: 400 }}>(optional)</span></label>
      <textarea id="note" name="note" rows={3} />
      <button className={"btn btn-primary" + (phase === "sent" ? " added" : "")} style={{ marginTop: 22 }}>
        <SendLabel phase={phase} idle="Enquire on WhatsApp" sent="Opening WhatsApp" />
      </button>
      <Msg m={m} />
    </form>
  );
}
