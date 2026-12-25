"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconCheck } from "./Icons";

const codeOk = (v: string) => /^[A-Z0-9-]{6,24}$/.test(v.trim().toUpperCase());

export default function ManualCodeEntry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [shaking, setShaking] = useState(false);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!codeOk(c)) {
      setErr("Please enter the code printed on your card (6–24 characters).");
      setShaking(false);
      requestAnimationFrame(() => setShaking(true));
      return;
    }
    router.push(`/reward/${encodeURIComponent(c)}`);
  };
  return (
    <section className="manual" aria-label="Parcel card code">
      <h2>Received a parcel card?</h2>
      <p>If the QR code will not scan, enter the code printed on your card here to claim your ₹100 off coupon, valid on orders of ₹499 or more.</p>
      <form className={"manual-row" + (shaking ? " shake" : "")} onAnimationEnd={() => setShaking(false)} onSubmit={go}>
        <div className={"fld" + (codeOk(code) ? " ok" : "")}>
          <input aria-label="Card code" placeholder="Enter your card code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
          <span className="fld-tick" aria-hidden="true"><IconCheck strokeWidth={2.4} /></span>
        </div>
        <button type="submit" className="btn btn-primary">Claim my coupon</button>
      </form>
      {err && <p className="msg err" role="alert">{err}</p>}
    </section>
  );
}
