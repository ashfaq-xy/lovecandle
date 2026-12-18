"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ManualCodeEntry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{6,24}$/.test(c)) { setErr("Please enter the code printed on your card (6–24 characters)."); return; }
    router.push(`/reward/${encodeURIComponent(c)}`);
  };
  return (
    <section className="manual" aria-label="Parcel card code">
      <h2>Received a parcel card?</h2>
      <p>If the QR code will not scan, enter the code printed on your card here to claim your ₹100 off coupon.</p>
      <form className="manual-row" onSubmit={go}>
        <input aria-label="Card code" placeholder="Enter your card code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
        <button type="submit" className="btn btn-primary">Claim my coupon</button>
      </form>
      {err && <p className="msg err" role="alert">{err}</p>}
    </section>
  );
}
