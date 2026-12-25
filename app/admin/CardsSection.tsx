"use client";
import { useCallback, useEffect, useState } from "react";
import { Dash, Msg, TableState, fmtDate, post, adminFetch, TableSkeleton } from "./shared";

const BATCH_KEY = "lc-admin-last-batch";

export default function CardsSection() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [count, setCount] = useState(8);
  const [batch, setBatch] = useState<{ batchId: string; codes: string[] } | null>(null);
  const [batchRestored, setBatchRestored] = useState(false);
  const [m, setM] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/coupon").then((r) => r.json())
      .then((j) => { if (j.ok) setDash(j); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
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
    const r = await adminFetch("/api/admin/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok) {
      const blob = await r.blob(); const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `lovecandle-${batch.batchId}.pdf`; a.click(); URL.revokeObjectURL(a.href);
      setM({ ok: true, text: "PDF downloaded. Print one sheet first and scan a card with your phone before printing the rest." });
    } else setM({ ok: false, text: "Could not create the PDF. Please try again." });
    setBusy("");
  };

  return (
    <div className="adm-page">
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
        {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Card batches</h2>
        <p>Fresh cards have not been scanned yet. Scanned cards have given a coupon; redeemed coupons were used on an order.</p>
        {dash === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the batches. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading batches…" />
        ) : dash.batches.length === 0 ? (
          <TableState>No card batches yet.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-cards-table">
              <thead><tr><th>Batch</th><th>Created</th><th>Cards</th><th>Fresh</th><th>Scanned</th><th>Redeemed</th></tr></thead>
              <tbody>{dash.batches.map((b) => (
                <tr key={b.batch_id}>
                  <td data-label="Batch">{b.batch_id}</td>
                  <td data-label="Created">{fmtDate(b.created_at)}</td>
                  <td data-label="Cards">{b.total}</td>
                  <td data-label="Fresh">{b.total - b.scanned}</td>
                  <td data-label="Scanned">{b.scanned}</td>
                  <td data-label="Redeemed">{b.redeemed}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
