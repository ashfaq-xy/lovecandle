"use client";
import { useCallback, useEffect, useState } from "react";
import { Msg, Pagination, TableSkeleton, TableState, fmtDate, post, rupees, adminFetch } from "./shared";
import { ADMIN_PAGE_SIZE, pageSlice } from "@/lib/reel32-core";

interface Customer {
  name: string; phone: string; address: string; pincode: string; pinArea?: string;
  orders: number; total: number; paidTotal: number; unpaidTotal: number; lastOrder: string | null; consent: boolean;
}

export default function CustomersSection() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [delPhone, setDelPhone] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [m, setM] = useState<Msg>(null);
  const [page, setPage] = useState(1);
  const paged = pageSlice(customers ?? [], page, ADMIN_PAGE_SIZE);

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/coupon?list=1").then((r) => r.json())
      .then((j) => { if (j.ok) setCustomers(j.customers); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  const doDelete = async () => {
    setBusy(true); setConfirmDelete(false);
    const j = await post("/api/admin/coupon", { action: "delete-customer", phone: delPhone });
    setM(j.ok ? { ok: true, text: j.deleted ? `${j.deleted} record(s) deleted.` : "No record found for that number." } : { ok: false, text: j.message || "Delete failed." });
    if (j.ok) { setDelPhone(""); load(); }
    setBusy(false);
  };

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Customer list</h2>
        <p>Everyone who has ordered or shared their number with consent, with their latest delivery details.</p>
        {customers === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the customers. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading customers…" />
        ) : customers.length === 0 ? (
          <TableState>No customers yet. Orders and consented numbers will appear here.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-customers-table">
              <thead><tr><th>Name</th><th>Phone</th><th>Address</th><th>PIN</th><th>Orders</th><th>Paid</th><th>Last order</th><th>Consent</th></tr></thead>
              <tbody>
                {paged.items.map((c) => (
                  <tr key={c.phone}>
                    <td data-label="Name">{c.name || "—"}</td>
                    <td data-label="Phone">{c.phone}</td>
                    <td data-label="Address">{c.address || "—"}</td>
                    <td data-label="PIN">{c.pincode ? <>{c.pincode}{c.pinArea ? <><br /><span className="adm-pin-area">{c.pinArea}</span></> : null}</> : "—"}</td>
                    <td data-label="Orders">{c.orders ? `${c.orders} · ${rupees(c.total)}` : "0"}</td>
                    <td data-label="Paid">{!c.orders ? "—" : c.paidTotal && c.unpaidTotal ? `Paid ${rupees(c.paidTotal)} · Not paid ${rupees(c.unpaidTotal)}` : c.paidTotal ? `Paid · ${rupees(c.paidTotal)}` : `Not paid · ${rupees(c.unpaidTotal)}`}</td>
                    <td data-label="Last order">{c.lastOrder ? fmtDate(c.lastOrder) : "—"}</td>
                    <td data-label="Consent">{c.consent ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {customers !== null && customers.length > 0 && (
          <Pagination total={customers.length} page={paged.page} perPage={ADMIN_PAGE_SIZE}
            onPage={setPage} noun="customers" />
        )}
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
