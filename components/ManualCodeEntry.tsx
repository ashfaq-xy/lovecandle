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
    if (!/^[A-Z0-9-]{6,24}$/.test(c)) { setErr("Card par likha code sahi se dalo (6–24 akshar/ank)."); return; }
    router.push(`/reward/${encodeURIComponent(c)}`);
  };
  return (
    <section className="manual" aria-label="Parcel card code">
      <h2>Parcel card mila hai?</h2>
      <p>QR scan nahi ho raha to card par likha code yahan dalo — aapka ₹100 off coupon mil jayega.</p>
      <form className="manual-row" onSubmit={go}>
        <input aria-label="Card code" placeholder="Card code likho" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
        <button type="submit" className="btn btn-primary">Coupon lo</button>
      </form>
      {err && <p className="msg err" role="alert">{err}</p>}
    </section>
  );
}
