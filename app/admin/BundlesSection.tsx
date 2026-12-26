"use client";
import { useCallback, useEffect, useState } from "react";
import { TableState, fmtDateTime, post, rupees, adminFetch, TableSkeleton } from "./shared";

interface Bundle {
  id: string; name: string; description: string; price: number;
  items: Array<{ id: string; qty: number }>; active: boolean; createdAt: string;
}
interface ProductRow { id: string; name: string; price: number | null }
interface WaitlistEntry {
  id: number; productId: string; productName: string; phone: string;
  createdAt: string; notifiedAt: string | null; whatsapp: string;
}

export default function BundlesSection() {
  const [bundles, setBundles] = useState<Bundle[] | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[] | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    adminFetch("/api/admin/bundles").then((r) => r.json())
      .then((j) => { if (j.ok) setBundles(j.bundles); }).catch(() => {});
    adminFetch("/api/admin/products").then((r) => r.json())
      .then((j) => { if (j.ok) setProducts((j.products ?? []).filter((x: {id:string}) => !x.id.startsWith("BND-"))); }).catch(() => {});
    adminFetch("/api/admin/waitlist").then((r) => r.json())
      .then((j) => { if (j.ok) setWaitlist(j.waitlist); }).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const items = Object.entries(qty)
    .filter(([, q]) => q > 0).map(([id, q]) => ({ id, qty: q }));
  const separateTotal = items.reduce((a, it) => {
    const p = products.find((x) => x.id === it.id);
    return a + (p?.price ?? 0) * it.qty;
  }, 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const j = await post("/api/admin/bundles", {
      name, description, price: Number(price), items, active: true,
    });
    setBusy(false);
    if (j.ok) {
      setMsg({ ok: true, text: `Bundle "${j.bundle.name}" is live in the shop at ${rupees(j.bundle.price)}.` });
      setName(""); setDescription(""); setPrice(""); setQty({});
      load();
    } else setMsg({ ok: false, text: j.message || "Could not save the bundle." });
  };

  const toggleActive = async (b: Bundle) => {
    const j = await post("/api/admin/bundles", { ...b, active: !b.active });
    if (j.ok) load();
    else setMsg({ ok: false, text: j.message || "Could not update the bundle." });
  };
  const remove = async (b: Bundle) => {
    if (!window.confirm(`Delete bundle "${b.name}"? Past orders keep their records.`)) return;
    const r = await adminFetch(`/api/admin/bundles?id=${encodeURIComponent(b.id)}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    if (j.ok) load();
    else setMsg({ ok: false, text: j.message || "Could not delete the bundle." });
  };
  const markNotified = async (w: WaitlistEntry) => {
    const j = await post("/api/admin/waitlist", { id: w.id });
    if (j.ok) load();
  };

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Bundles</h2>
        <p>Build a set from existing candles at your own bundle price. It appears in the shop
          immediately; stock follows the component candles. No bundle exists until you create one.
          For a pack of 2 or 3 of the same candle, use the pack presets in the form below —
          you still set the pack price yourself.</p>
        {bundles === null ? <TableSkeleton label="Loading bundles…" />
          : bundles.length === 0 ? <TableState>No bundles yet. Create the first one below.</TableState>
          : (
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>Bundle</th><th>Candles</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{bundles.map((b) => (
                <tr key={b.id}>
                  <td>{b.name}{b.description ? <><br />{b.description}</> : null}</td>
                  <td>{b.items.map((it) =>
                    `${products.find((p) => p.id === it.id)?.name ?? it.id} × ${it.qty}`).join(", ")}</td>
                  <td>{rupees(b.price)}</td>
                  <td>{b.active ? "Live in shop" : "Hidden"}</td>
                  <td><div className="adm-actions">
                    <button type="button" className="btn" onClick={() => toggleActive(b)}>
                      {b.active ? "Hide" : "Show in shop"}
                    </button>
                    <button type="button" className="btn" onClick={() => remove(b)}>Delete</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}

        <form onSubmit={save} className="adm-bundle-form">
          <h3>Create a bundle</h3>
          <label htmlFor="bundle-name">Bundle name</label>
          <input id="bundle-name" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Festive Duo" required />
          <label htmlFor="bundle-desc">Description (optional)</label>
          <input id="bundle-desc" value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Shown on the shop card and product page" />
          <label htmlFor="bundle-price">Bundle price ₹</label>
          <input id="bundle-price" type="number" min="1" step="1" value={price}
            onChange={(e) => setPrice(e.target.value)} required />
          <div className="adm-toolbar" role="group" aria-label="Pack presets">
            <div>
              <label htmlFor="pack-candle">Pack preset candle</label>
              <select id="pack-candle" defaultValue=""
                onChange={(e) => { const id = e.target.value; if (id) setQty({ [id]: 2 }); }}>
                <option value="">Choose a candle…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <button type="button" className="btn" onClick={() => {
              const id = Object.keys(qty).find((k) => qty[k] > 0);
              if (id) { setQty({ [id]: 2 }); const n = products.find((p) => p.id === id)?.name; if (n) setName(`${n} — Pack of 2`); }
            }}>Pack of 2</button>
            <button type="button" className="btn" onClick={() => {
              const id = Object.keys(qty).find((k) => qty[k] > 0);
              if (id) { setQty({ [id]: 3 }); const n = products.find((p) => p.id === id)?.name; if (n) setName(`${n} — Pack of 3`); }
            }}>Pack of 3</button>
          </div>
          <fieldset>
            <legend>Candles in the set (quantity each)</legend>
            {products.map((p) => (
              <div key={p.id} className="adm-bundle-item">
                <label htmlFor={`bundle-qty-${p.id}`}>
                  {p.name}{p.price != null ? ` — ${rupees(p.price)}` : ""}
                </label>
                <input id={`bundle-qty-${p.id}`} type="number" min="0" max="20"
                  value={qty[p.id] ?? 0}
                  onChange={(e) => setQty((q) => ({ ...q, [p.id]: Number(e.target.value) || 0 }))} />
              </div>
            ))}
          </fieldset>
          {items.length > 0 && (
            <p role="status">Bought separately: {rupees(separateTotal)}
              {Number(price) > 0 && separateTotal > Number(price)
                ? ` — bundle saves the customer ${rupees(separateTotal - Number(price))}.`
                : Number(price) > 0 ? " — bundle price is not below the separate total." : ""}</p>
          )}
          {msg && <p className={msg.ok ? "msg ok" : "msg err"} role="status">{msg.text}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Create bundle"}
          </button>
        </form>
      </section>

      <section className="adm-sec">
        <h2>Notify-me waitlist</h2>
        <p>Customers who asked to be messaged on WhatsApp when an out-of-stock candle returns.
          Message them, then mark each entry as notified.</p>
        {waitlist === null ? <TableSkeleton label="Loading waitlist…" />
          : waitlist.length === 0 ? <TableState>No one is waiting right now. The notify-me form appears on out-of-stock candle pages.</TableState>
          : (
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>Candle</th><th>Phone</th><th>Asked on</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>{waitlist.map((w) => (
                <tr key={w.id}>
                  <td>{w.productName}</td><td>{w.phone}</td>
                  <td>{fmtDateTime(w.createdAt)}</td>
                  <td>{w.notifiedAt ? `Notified ${fmtDateTime(w.notifiedAt)}` : "Waiting"}</td>
                  <td><div className="adm-actions">
                    <a className="btn" href={w.whatsapp} target="_blank" rel="noopener noreferrer">
                      WhatsApp customer
                    </a>
                    {!w.notifiedAt && (
                      <button type="button" className="btn" onClick={() => markNotified(w)}>
                        Mark notified
                      </button>
                    )}
                  </div></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
      </section>
    </div>
  );
}
