"use client";
import { useCallback, useEffect, useState } from "react";
import { Dash, Msg, TableState, fmtDate, fmtDateTime, post, adminFetch, TableSkeleton } from "./shared";

export default function CouponsSection() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [verify, setVerify] = useState<Msg>(null);
  const [confirmRedeem, setConfirmRedeem] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/coupon").then((r) => r.json())
      .then((j) => { if (j.ok) setDash(j); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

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

  return (
    <div className="adm-page">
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
        {dash === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the scans. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading scans…" />
        ) : dash.recent.length === 0 ? (
          <TableState>No scans yet.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-scans-table">
              <thead><tr><th>Time</th><th>Coupon</th><th>Status</th><th>Expiry</th><th>Phone (with consent)</th></tr></thead>
              <tbody>{dash.recent.map((r, i) => (
                <tr key={i}>
                  <td data-label="Time">{fmtDateTime(r.scanned_at)}</td>
                  <td data-label="Coupon" className="adm-mono">{r.coupon_code}</td>
                  <td data-label="Status">
                    {(() => { const expired = r.coupon_status !== "redeemed" && r.coupon_expiry && new Date(r.coupon_expiry) < new Date(); return (
                    <span className={`adm-badge ${r.coupon_status === "redeemed" || expired ? "adm-badge-failed" : "adm-badge-paid"}`}>
                      {r.coupon_status === "redeemed" ? "Redeemed" : expired ? "Expired" : "Live"}
                    </span> ); })()}
                  </td>
                  <td data-label="Expiry">{r.coupon_expiry ? fmtDate(r.coupon_expiry) : "—"}</td>
                  <td data-label="Phone">{r.phone || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
