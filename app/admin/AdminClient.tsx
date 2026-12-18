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
    if (j.ok) router.refresh(); else setM({ ok: false, text: j.message || "Sign in nahi ho paya." });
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
    if (j.ok) { setBatch({ batchId: j.batchId, codes: j.codes }); setM({ ok: true, text: `${j.codes.length} codes ban gaye (${j.batchId}). Ab PDF download karke ek sheet test-print karo.` }); load(); }
    else setM({ ok: false, text: j.message || "Batch nahi bana." });
    setBusy("");
  };
  const downloadPdf = async () => {
    if (!batch) return; setBusy("pdf");
    const r = await fetch("/api/admin/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok) {
      const blob = await r.blob(); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `lovecandle-${batch.batchId}.pdf`; a.click(); URL.revokeObjectURL(a.href);
    } else setM({ ok: false, text: "PDF nahi ban paya." });
    setBusy("");
  };
  const doVerify = async () => {
    setBusy("verify"); setVerify(null);
    const j = await post("/api/admin/coupon", { action: "verify", code: coupon });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Check nahi ho paya." });
    else if (j.result.status === "valid") setVerify({ ok: true, text: `Valid hai — ₹${j.result.coupon.value} off, min order ₹${j.result.coupon.minOrder}, expiry ${j.result.coupon.expiryLabel}. Order confirm hone par "Redeem" dabao.` });
    else setVerify({ ok: false, text: { not_found: "Ye coupon code mila hi nahi.", redeemed: "Ye coupon pehle hi use ho chuka hai.", expired: "Ye coupon expire ho chuka hai." }[j.result.status as string] || "Valid nahi hai." });
    setBusy("");
  };
  const doRedeem = async () => {
    setBusy("redeem");
    const j = await post("/api/admin/coupon", { action: "redeem", code: coupon });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Redeem nahi ho paya." });
    else setVerify(j.result === "redeemed" ? { ok: true, text: "Redeem ho gaya. Ye coupon ab dobara nahi chalega." } : { ok: false, text: { not_found: "Coupon mila nahi.", already_redeemed: "Pehle hi redeem ho chuka hai.", expired: "Coupon expire ho chuka hai." }[j.result as string] || "Redeem nahi hua." });
    load(); setBusy("");
  };
  const doDelete = async () => {
    setBusy("del");
    const j = await post("/api/admin/coupon", { action: "delete-customer", phone: delPhone });
    setM(j.ok ? { ok: true, text: `${j.deleted} record delete ho gaya.` } : { ok: false, text: j.message || "Delete nahi hua." });
    setBusy("");
  };
  const signOut = async () => { await fetch("/api/admin/login", { method: "DELETE" }); router.refresh(); };

  return (
    <div>
      <div className="adm-top">
        <p className="lede">Coupon: ₹{dash?.config.value ?? 100} off · min order ₹{dash?.config.minOrder ?? 499} · {dash?.config.expiryDays ?? 30} din valid</p>
        <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
      </div>
      {dash ? (
        <div className="adm-grid">
          <div className="adm-stat"><b>{dash.generated}</b><span>Cards generated</span></div>
          <div className="adm-stat"><b>{dash.scanned}</b><span>Scanned ({dash.scanRate}%)</span></div>
          <div className="adm-stat"><b>{dash.redeemed}</b><span>Redeemed ({dash.redemptionRate}%)</span></div>
          <div className="adm-stat"><b>{dash.coupons - dash.redeemed}</b><span>Coupons live</span></div>
        </div>
      ) : <p className="lede">Stats load ho rahe hain…</p>}

      <section className="adm-sec">
        <h2>Naye cards banao</h2>
        <p>Kitne QR cards chahiye? Pehli baar 8 (ek A4 sheet) bana kar test-print karo aur phone se scan karke dekho, phir bada batch banao.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-count">Cards ki sankhya (1–500)</label><input id="adm-count" type="number" min={1} max={500} value={count} onChange={(e) => setCount(Number(e.target.value))} /></div>
          <button type="button" className="btn btn-primary" onClick={genBatch} disabled={busy === "batch"}>{busy === "batch" ? "Ban raha hai…" : "Codes banao"}</button>
          {batch && <button type="button" className="btn btn-ink" onClick={downloadPdf} disabled={busy === "pdf"}>{busy === "pdf" ? "PDF ban raha hai…" : "Print PDF download karo"}</button>}
        </div>
        {batch && <p className="adm-codes">Batch {batch.batchId}: {batch.codes.join(", ")}</p>}
      </section>

      <section className="adm-sec">
        <h2>Coupon check karo</h2>
        <p>Customer ne WhatsApp par jo coupon code bheja hai wo dalo. Pehle check karo, order pakka ho jaye tabhi Redeem dabao — redeem ke baad coupon dobara nahi chalega.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-coupon">Coupon code</label><input id="adm-coupon" placeholder="LOVEXXXXXX" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} autoComplete="off" /></div>
          <button type="button" className="btn" onClick={doVerify} disabled={busy === "verify" || !coupon}>Check karo</button>
          <button type="button" className="btn btn-primary" onClick={doRedeem} disabled={busy === "redeem" || !coupon}>Redeem karo</button>
        </div>
        {verify && <p className={`msg ${verify.ok ? "ok" : "err"}`} role="status">{verify.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Recent scans</h2>
        {dash?.recent.length ? (
          <table className="adm-table"><thead><tr><th>Time</th><th>Coupon</th><th>Phone (consent wale)</th></tr></thead>
            <tbody>{dash.recent.map((r, i) => <tr key={i}><td>{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(r.scanned_at))}</td><td>{r.coupon_code}</td><td>{r.phone || "—"}</td></tr>)}</tbody></table>
        ) : <p>Abhi koi scan nahi hua.</p>}
        <p style={{ marginTop: 14 }}><a className="btn btn-sm" href="/api/admin/coupon?csv=1">Customer list CSV download karo</a></p>
      </section>

      <section className="adm-sec">
        <h2>Customer number delete karo</h2>
        <p>Koi customer bole to uska number yahan se hata do.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-del">Phone number</label><input id="adm-del" inputMode="tel" value={delPhone} onChange={(e) => setDelPhone(e.target.value)} /></div>
          <button type="button" className="btn" onClick={doDelete} disabled={busy === "del" || !delPhone}>Delete karo</button>
        </div>
      </section>
      {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
    </div>
  );
}
