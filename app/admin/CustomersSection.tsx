"use client";
import { useState } from "react";
import { Msg, post } from "./shared";

export default function CustomersSection() {
  const [delPhone, setDelPhone] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [m, setM] = useState<Msg>(null);

  const doDelete = async () => {
    setBusy(true); setConfirmDelete(false);
    const j = await post("/api/admin/coupon", { action: "delete-customer", phone: delPhone });
    setM(j.ok ? { ok: true, text: j.deleted ? `${j.deleted} record(s) deleted.` : "No record found for that number." } : { ok: false, text: j.message || "Delete failed." });
    if (j.ok) setDelPhone("");
    setBusy(false);
  };

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Customer list</h2>
        <p>Download customer numbers collected with consent, together with their delivery and order details, as a CSV file.</p>
        <p><a className="btn btn-sm" href="/api/admin/coupon?csv=1">Download customer list (CSV)</a></p>
      </section>

      <section className="adm-sec">
        <h2>Delete a customer number</h2>
        <p>Remove a customer&apos;s number here if they ask you to.</p>
        <div className="adm-row">
          <div><label htmlFor="adm-del">Phone number</label><input id="adm-del" inputMode="tel" value={delPhone} onChange={(e) => { setDelPhone(e.target.value); setConfirmDelete(false); }} /></div>
          {confirmDelete ? (
            <>
              <button type="button" className="btn btn-primary" onClick={doDelete} disabled={busy}>{busy ? "Deleting…" : "Yes, delete it"}</button>
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirmDelete(true)} disabled={busy || !delPhone}>Delete</button>
          )}
        </div>
        {confirmDelete && <p className="adm-warn">This permanently removes the number from the customer list. This cannot be undone.</p>}
        {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
      </section>
    </div>
  );
}
