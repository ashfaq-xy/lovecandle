"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import PricesSection from "./PricesSection";
import OrdersSection from "./OrdersSection";
import TwoFactorSection from "./TwoFactorSection";

type Msg = { ok: boolean; text: string } | null;
interface Dash {
  generated: number; scanned: number; redeemed: number; coupons: number; liveCoupons: number;
  scanRate: number; redemptionRate: number;
  recent: Array<{ scanned_at: string; coupon_code: string; coupon_status: string; phone: string | null }>;
  batches: Array<{ batch_id: string; created_at: string; total: number; scanned: number; redeemed: number }>;
  config: { value: number; minOrder: number; expiryDays: number };
}

const BATCH_KEY = "lc-admin-last-batch";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function LoginForm() {
  const router = useRouter();
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false); const [m, setM] = useState<Msg>(null);
  const [captcha, setCaptcha] = useState<{ question: string; token: string } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const loadCaptcha = async (onlyIfRequired = false) => {
    try {
      const r = await fetch("/api/admin/login/captcha");
      const j = await r.json();
      if (j.ok && (!onlyIfRequired || j.captchaRequired)) {
        setCaptcha({ question: j.question, token: j.token }); setCaptchaAnswer("");
      }
    } catch {}
  };
  // Show the verification question up front when failures have already
  // piled up, instead of only after a wasted first submit.
  useEffect(() => { loadCaptcha(true); }, []);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setM(null);
    const j = await post("/api/admin/login", {
      password: pw,
      captchaToken: captcha?.token,
      captchaAnswer: captchaAnswer.trim(),
      twoFactorCode: twoFactorCode.trim(),
    });
    if (j.ok) { router.refresh(); return; }
    if (j.twoFactorRequired) setTwoFactorRequired(true);
    setM({ ok: false, text: j.message || "Sign-in failed." });
    if (j.captchaRequired) await loadCaptcha();
    setBusy(false);
  };
  return (
    <form onSubmit={go} style={{ maxWidth: 420 }}>
      <label htmlFor="adm-pw">Admin password</label>
      <input id="adm-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      {captcha && (
        <>
          <label htmlFor="adm-captcha" style={{ marginTop: 16, display: "block" }}>
            Verification: what is {captcha.question}?
          </label>
          <input
            id="adm-captcha"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={captchaAnswer}
            onChange={(e) => setCaptchaAnswer(e.target.value)}
            aria-label={`Verification question: what is ${captcha.question}?`}
          />
        </>
      )}
      {twoFactorRequired && (
        <>
          <label htmlFor="adm-2fa" style={{ marginTop: 16, display: "block" }}>
            Authenticator code
          </label>
          <input
            id="adm-2fa"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit code, or a recovery code"
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value)}
            autoFocus
          />
        </>
      )}
      <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy || !pw || (!!captcha && !captchaAnswer.trim()) || (twoFactorRequired && !twoFactorCode.trim())}>{busy ? "Signing in…" : "Sign in"}</button>
      {m && <p className="msg err" role="alert">{m.text}</p>}
    </form>
  );
}

export function Dashboard() {
  const router = useRouter();
  const [dash, setDash] = useState<Dash | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [count, setCount] = useState(8);
  const [batch, setBatch] = useState<{ batchId: string; codes: string[] } | null>(null);
  const [batchRestored, setBatchRestored] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [verify, setVerify] = useState<Msg>(null);
  const [confirmRedeem, setConfirmRedeem] = useState(false);
  const [delPhone, setDelPhone] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [m, setM] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    setLoadErr(false);
    fetch("/api/admin/coupon").then((r) => r.json()).then((j) => { if (j.ok) setDash(j); else setLoadErr(true); }).catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  // Restore the last created batch so its PDF can be downloaded again after a
  // refresh (codes are stored hashed on the server and cannot be recovered).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BATCH_KEY);
      if (raw) {
        const b = JSON.parse(raw);
        if (b && typeof b.batchId === "string" && Array.isArray(b.codes) && b.codes.length) { setBatch(b); setBatchRestored(true); }
      }
    } catch {}
  }, []);

  const genBatch = async () => {
    if (!Number.isInteger(count) || count < 1 || count > 500) { setM({ ok: false, text: "Please enter a number of cards between 1 and 500." }); return; }
    setBusy("batch"); setM(null);
    const j = await post("/api/admin/batch", { count });
    if (j.ok) {
      const b = { batchId: j.batchId, codes: j.codes };
      setBatch(b); setBatchRestored(false);
      try { localStorage.setItem(BATCH_KEY, JSON.stringify(b)); } catch {}
      setM({ ok: true, text: `${j.codes.length} codes created (${j.batchId}). Download the PDF and test-print one sheet.` });
      load();
    } else setM({ ok: false, text: j.message || "Could not create the batch." });
    setBusy("");
  };
  const forgetBatch = () => {
    setBatch(null); setBatchRestored(false);
    try { localStorage.removeItem(BATCH_KEY); } catch {}
    setM({ ok: true, text: "Batch cleared from this browser. The cards themselves still work — only the re-download copy here was removed." });
  };
  const copyCodes = async () => {
    if (!batch) return;
    try { await navigator.clipboard.writeText(batch.codes.join("\n")); setM({ ok: true, text: "Codes copied." }); }
    catch { setM({ ok: false, text: "Copy failed — select the codes below and copy them manually." }); }
  };
  const downloadPdf = async () => {
    if (!batch) return; setBusy("pdf"); setM(null);
    const r = await fetch("/api/admin/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok) {
      const blob = await r.blob(); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `lovecandle-${batch.batchId}.pdf`; a.click(); URL.revokeObjectURL(a.href);
      setM({ ok: true, text: "PDF downloaded. Print one sheet first and scan a card with your phone before printing the rest." });
    } else setM({ ok: false, text: "Could not create the PDF. Please try again." });
    setBusy("");
  };
  const doVerify = async () => {
    setBusy("verify"); setVerify(null); setConfirmRedeem(false);
    const j = await post("/api/admin/coupon", { action: "verify", code: coupon.trim() });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Could not check the coupon." });
    else if (j.result.status === "valid") setVerify({ ok: true, text: `Valid — coupon ${j.result.coupon.code}: ₹${j.result.coupon.value} off, min order ₹${j.result.coupon.minOrder}, expiry ${j.result.coupon.expiryLabel}. Once the order is confirmed, click "Redeem".` });
    else if (j.result.status === "redeemed") setVerify({ ok: false, text: `Coupon ${j.result.coupon.code} has already been used${j.result.coupon.redeemedAtLabel ? ` (redeemed on ${j.result.coupon.redeemedAtLabel})` : ""}. It cannot be used again.` });
    else if (j.result.status === "expired") setVerify({ ok: false, text: `Coupon ${j.result.coupon.code} expired on ${j.result.coupon.expiryLabel}.` });
    else setVerify({ ok: false, text: "This code was not found. Please check the coupon code (it starts with LOVE) or the card code and try again." });
    setBusy("");
  };
  const doRedeem = async () => {
    setBusy("redeem"); setConfirmRedeem(false);
    const j = await post("/api/admin/coupon", { action: "redeem", code: coupon.trim() });
    if (!j.ok) setVerify({ ok: false, text: j.message || "Could not redeem the coupon." });
    else setVerify(j.result === "redeemed" ? { ok: true, text: "Redeemed. This coupon cannot be used again." } : { ok: false, text: { not_found: "Code not found. Please check the coupon code (it starts with LOVE) or the card code and try again.", already_redeemed: "This coupon has already been redeemed.", expired: "This coupon has expired." }[j.result as string] || "Redemption failed." });
    load(); setBusy("");
  };
  const doDelete = async () => {
    setBusy("del"); setConfirmDelete(false);
    const j = await post("/api/admin/coupon", { action: "delete-customer", phone: delPhone });
    setM(j.ok ? { ok: true, text: j.deleted ? `${j.deleted} record(s) deleted.` : "No record found for that number." } : { ok: false, text: j.message || "Delete failed." });
    if (j.ok) { setDelPhone(""); load(); }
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
          <div className="adm-stat"><b>{dash.liveCoupons}</b><span>Coupons live</span></div>
        </div>
      ) : loadErr ? (
        <p className="msg err" role="alert">Could not load the stats. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
      ) : <p className="lede">Loading stats…</p>}

      <TwoFactorSection />

      <PricesSection />
      <OrdersSection />

      <section className="adm-sec">
        <h2>Create new cards</h2>
        <p>How many QR cards do you need? Create 8 first (one A4 sheet), test-print it and scan it with your phone, then create a larger batch.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-count">Number of cards (1–500)</label><input id="adm-count" type="number" min={1} max={500} value={count} onChange={(e) => setCount(Number(e.target.value))} /></div>
          <button type="button" className="btn btn-primary" onClick={genBatch} disabled={busy === "batch"}>{busy === "batch" ? "Creating…" : "Create codes"}</button>
        </div>
        {batch && (
          <div className="adm-batch">
            <p className="adm-batch-t">
              {batchRestored ? "Your last batch (saved in this browser): " : "Latest batch: "}
              <strong>{batch.batchId}</strong> — {batch.codes.length} cards
            </p>
            <div className="adm-actions">
              <button type="button" className="btn btn-ink btn-sm" onClick={downloadPdf} disabled={busy === "pdf"}>{busy === "pdf" ? "Creating PDF…" : "Download print PDF"}</button>
              <button type="button" className="btn btn-sm" onClick={copyCodes}>Copy codes</button>
              <button type="button" className="link-btn" onClick={forgetBatch}>Clear from this browser</button>
            </div>
            <p className="adm-codes">{batch.codes.join(", ")}</p>
          </div>
        )}
      </section>

      {dash?.batches.length ? (
        <section className="adm-sec">
          <h2>Card batches</h2>
          <p>Fresh cards have not been scanned yet. Scanned cards have given a coupon; redeemed coupons were used on an order.</p>
          <div className="adm-table-wrap">
            <table className="adm-table"><thead><tr><th>Batch</th><th>Created</th><th>Cards</th><th>Fresh</th><th>Scanned</th><th>Redeemed</th></tr></thead>
              <tbody>{dash.batches.map((b) => (
                <tr key={b.batch_id}><td>{b.batch_id}</td><td>{fmtDate(b.created_at)}</td><td>{b.total}</td><td>{b.total - b.scanned}</td><td>{b.scanned}</td><td>{b.redeemed}</td></tr>
              ))}</tbody></table>
          </div>
        </section>
      ) : null}

      <section className="adm-sec">
        <h2>Check a coupon</h2>
        <p>Enter the coupon code the customer sent on WhatsApp (it starts with LOVE), or the code printed on their card. Check it first, and redeem only once the order is confirmed — a redeemed coupon cannot be used again. Coupons from online orders are redeemed automatically after payment.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-coupon">Coupon or card code</label><input id="adm-coupon" placeholder="LOVEXXXXXXXXXX" value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setConfirmRedeem(false); }} autoComplete="off" /></div>
          <button type="button" className="btn" onClick={doVerify} disabled={busy === "verify" || !coupon.trim()}>{busy === "verify" ? "Checking…" : "Check"}</button>
          {confirmRedeem ? (
            <>
              <button type="button" className="btn btn-primary" onClick={doRedeem} disabled={busy === "redeem"}>{busy === "redeem" ? "Redeeming…" : "Yes, redeem it"}</button>
              <button type="button" className="btn" onClick={() => setConfirmRedeem(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setConfirmRedeem(true)} disabled={busy === "redeem" || !coupon.trim()}>Redeem</button>
          )}
        </div>
        {confirmRedeem && <p className="adm-warn">Redeeming is final — this coupon will not work again. Redeem only after the order is confirmed.</p>}
        {verify && <p className={`msg ${verify.ok ? "ok" : "err"}`} role="status">{verify.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Recent scans</h2>
        {dash?.recent.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table"><thead><tr><th>Time</th><th>Coupon</th><th>Status</th><th>Phone (with consent)</th></tr></thead>
              <tbody>{dash.recent.map((r, i) => (
                <tr key={i}><td>{fmtDateTime(r.scanned_at)}</td><td>{r.coupon_code}</td><td>{r.coupon_status === "redeemed" ? "Redeemed" : "Live"}</td><td>{r.phone || "—"}</td></tr>
              ))}</tbody></table>
          </div>
        ) : <p>No scans yet.</p>}
        <p style={{ marginTop: 14 }}><a className="btn btn-sm" href="/api/admin/coupon?csv=1">Download customer list (CSV)</a></p>
      </section>

      <section className="adm-sec">
        <h2>Delete a customer number</h2>
        <p>Remove a customer's number here if they ask you to.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-del">Phone number</label><input id="adm-del" inputMode="tel" value={delPhone} onChange={(e) => { setDelPhone(e.target.value); setConfirmDelete(false); }} /></div>
          {confirmDelete ? (
            <>
              <button type="button" className="btn btn-primary" onClick={doDelete} disabled={busy === "del"}>{busy === "del" ? "Deleting…" : "Yes, delete it"}</button>
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirmDelete(true)} disabled={busy === "del" || !delPhone}>Delete</button>
          )}
        </div>
        {confirmDelete && <p className="adm-warn">This permanently removes the number from the customer list.</p>}
      </section>
      {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
    </div>
  );
}
