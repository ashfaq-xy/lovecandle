"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Msg = { ok: boolean; text: string } | null;
interface Dash { generated: number; scanned: number; redeemed: number; coupons: number; scanRate: number; redemptionRate: number; recent: Array<{ scanned_at: string; coupon_code: string; phone: string | null }>; config: { value: number; minOrder: number; expiryDays: number }; }

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

export function LoginForm() {
  const router = useRouter();
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false); const [m, setM] = useState<Msg>(null);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setM(null);
    const j = await post("/api/admin/login", { password: pw });
    if (j.ok) router.refresh(); else setM({ ok: false, text: j.message || "Sign-in failed." });
    setBusy(false);
  };
  return (
    <form onSubmit={go} style={{ maxWidth: 420 }}>
      <label htmlFor="adm-pw">Admin password</label>
      <input id="adm-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy || !pw}>{busy ? "Signing in…" : "Sign in"}</button>
      {m && <p className="msg err" role="alert">{m.text}</p>}
    </form>
  );
}

export function Dashboard() {
  const router = useRouter();
  const [dash, setDash] = useState<Dash | null>(null);
  const [count, setCount] = useState(8);
  const [batch, setBatch] = useState<{ batchId: string; codes: string[] } | null>(null);
  const [coupon, setCoupon] = useState("");
  const [verify, setVerify] = useState<Msg>(null);
  const [delPhone, setDelPhone] = useState("");
  const [m, setM] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => { fetch("/api/admin/coupon").then((r) => r.json()).then((j) => { if (j.ok) setDash(j); }).catch(() => {}); }, []);
  useEffect(load, [load]);

  const genBatch = async () => {
    setBusy("batch"); setM(null);
    const j = await post("/api/admin/batch", { count });
    if (j.ok) { setBatch({ batchId: j.batchId, codes: j.codes }); setM({ ok: true, text: `${j.codes.length} codes created (${j.batchId}). Download the PDF and test-print one sheet.` }); load(); }
    else setM({ ok: false, text: j.message || "Could not create the batch." });
    setBusy("");
  };
  const downloadPdf = async () => {
    if (!batch) return; setBusy("pdf");
    const r = await fetch("/api/admin/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok) {
      const blob = await r.blob(); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `lovecandle-${batch.batchId}.pdf`; a.click(); URL.revokeObjectURL(a.href);
    } else setM({ ok: false, text: "Could not create the PDF." });
    setBusy("");
  };
  const doVerify = async () => {
    setBusy("verify"); setVerify(null);
    const j = await post("/api/admin/coupon", { action: "verify", code: coupon });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Could not check the coupon." });
    else if (j.result.status === "valid") setVerify({ ok: true, text: `Valid — ₹${j.result.coupon.value} off, min order ₹${j.result.coupon.minOrder}, expiry ${j.result.coupon.expiryLabel}. Once the order is confirmed, click "Redeem" .` });
    else setVerify({ ok: false, text: { not_found: "This code was not found. Please check the coupon code (it starts with LOVE) or the card code and try again.", redeemed: "This coupon has already been used.", expired: "This coupon has expired." }[j.result.status as string] || "This coupon is not valid." });
    setBusy("");
  };
  const doRedeem = async () => {
    setBusy("redeem");
    const j = await post("/api/admin/coupon", { action: "redeem", code: coupon });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Could not redeem the coupon." });
    else setVerify(j.result === "redeemed" ? { ok: true, text: "Redeemed. This coupon cannot be used again." } : { ok: false, text: { not_found: "Code not found. Please check the coupon code (it starts with LOVE) or the card code and try again.", already_redeemed: "This coupon has already been redeemed.", expired: "This coupon has expired." }[j.result as string] || "Redemption failed." });
    load(); setBusy("");
  };
  const doDelete = async () => {
    setBusy("del");
    const j = await post("/api/admin/coupon", { action: "delete-customer", phone: delPhone });
    setM(j.ok ? { ok: true, text: `${j.deleted} record(s) deleted.` } : { ok: false, text: j.message || "Delete failed." });
    setBusy("");
  };
  const signOut = async () => { await fetch("/api/admin/login", { method: "DELETE" }); router.refresh(); };

  return (
    <div>
      <div className="adm-top">
        <p className="lede">Coupon: ₹{dash?.config.value ?? 100} off · min order ₹{dash?.config.minOrder ?? 499} · valid for {dash?.config.expiryDays ?? 30} days</p>
        <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
      </div>
      {dash ? (
        <div className="adm-grid">
          <div className="adm-stat"><b>{dash.generated}</b><span>Cards generated</span></div>
          <div className="adm-stat"><b>{dash.scanned}</b><span>Scanned ({dash.scanRate}%)</span></div>
          <div className="adm-stat"><b>{dash.redeemed}</b><span>Redeemed ({dash.redemptionRate}%)</span></div>
          <div className="adm-stat"><b>{dash.coupons - dash.redeemed}</b><span>Coupons live</span></div>
        </div>
      ) : <p className="lede">Loading stats…</p>}

      <section className="adm-sec">
        <h2>Create new cards</h2>
        <p>How many QR cards do you need? Create 8 first (one A4 sheet), test-print it and scan it with your phone, then create a larger batch.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-count">Number of cards (1–500)</label><input id="adm-count" type="number" min={1} max={500} value={count} onChange={(e) => setCount(Number(e.target.value))} /></div>
          <button type="button" className="btn btn-primary" onClick={genBatch} disabled={busy === "batch"}>{busy === "batch" ? "Creating…" : "Create codes"}</button>
          {batch && <button type="button" className="btn btn-ink" onClick={downloadPdf} disabled={busy === "pdf"}>{busy === "pdf" ? "Creating PDF…" : "Download print PDF"}</button>}
        </div>
        {batch && <p className="adm-codes">Batch {batch.batchId}: {batch.codes.join(", ")}</p>}
      </section>

      <section className="adm-sec">
        <h2>Check a coupon</h2>
        <p>Enter the coupon code the customer sent on WhatsApp (it starts with LOVE). Check it first, and click Redeem only once the order is confirmed — a redeemed coupon cannot be used again.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-coupon">Coupon code</label><input id="adm-coupon" placeholder="LOVEXXXXXX" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} autoComplete="off" /></div>
          <button type="button" className="btn" onClick={doVerify} disabled={busy === "verify" || !coupon}>Check</button>
          <button type="button" className="btn btn-primary" onClick={doRedeem} disabled={busy === "redeem" || !coupon}>Redeem</button>
        </div>
        {verify && <p className={`msg ${verify.ok ? "ok" : "err"}`} role="status">{verify.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Recent scans</h2>
        {dash?.recent.length ? (
          <table className="adm-table"><thead><tr><th>Time</th><th>Coupon</th><th>Phone (with consent)</th></tr></thead>
            <tbody>{dash.recent.map((r, i) => <tr key={i}><td>{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(r.scanned_at))}</td><td>{r.coupon_code}</td><td>{r.phone || "—"}</td></tr>)}</tbody></table>
        ) : <p>No scans yet.</p>}
        <p style={{ marginTop: 14 }}><a className="btn btn-sm" href="/api/admin/coupon?csv=1">Download customer list (CSV)</a></p>
      </section>

      <section className="adm-sec">
        <h2>Delete a customer number</h2>
        <p>Remove a customer's number here if they ask you to.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-del">Phone number</label><input id="adm-del" inputMode="tel" value={delPhone} onChange={(e) => setDelPhone(e.target.value)} /></div>
          <button type="button" className="btn" onClick={doDelete} disabled={busy === "del" || !delPhone}>Delete</button>
        </div>
      </section>
      {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
    </div>
  );
}
