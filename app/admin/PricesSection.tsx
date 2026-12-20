"use client";
import { useCallback, useEffect, useState } from "react";

type Msg = { ok: boolean; text: string } | null;
interface Row {
  id: string;
  name: string;
  price: string;
  originalPrice: string;
  stock: "in" | "out";
  overridden: boolean;
  busy: boolean;
  msg: Msg;
}

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

const rupees = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && v.trim() !== "" ? `₹${n.toLocaleString("en-IN")}` : "";
};

export default function PricesSection() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  const load = useCallback(() => {
    setLoadErr(false);
    fetch("/api/admin/products")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) { setLoadErr(true); return; }
        setRows(j.products.map((p: { id: string; name: string; price: number | null; originalPrice: number | null; stock: string; overridden: boolean }) => ({
          id: p.id,
          name: p.name,
          price: p.price == null ? "" : String(p.price),
          originalPrice: p.originalPrice == null ? "" : String(p.originalPrice),
          stock: p.stock === "out" ? "out" : "in",
          overridden: p.overridden,
          busy: false,
          msg: null,
        })));
      })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  const patch = (id: string, part: Partial<Row>) =>
    setRows((prev) => prev?.map((r) => (r.id === id ? { ...r, ...part } : r)) ?? prev);

  const save = async (row: Row) => {
    const price = Number(row.price);
    if (!Number.isFinite(price) || price < 1) { patch(row.id, { msg: { ok: false, text: "Please enter a price of at least ₹1." } }); return; }
    let originalPrice: number | null = null;
    if (row.originalPrice.trim() !== "") {
      const op = Number(row.originalPrice);
      if (!Number.isFinite(op) || op <= price) { patch(row.id, { msg: { ok: false, text: "The original price must be higher than the price. Leave it blank if there is no discount." } }); return; }
      originalPrice = op;
    }
    patch(row.id, { busy: true, msg: null });
    const j = await post("/api/admin/products", { id: row.id, price, originalPrice, stock: row.stock });
    if (j.ok) {
      patch(row.id, {
        busy: false, overridden: true,
        msg: { ok: true, text: `Saved. The shop now shows ${row.name} at ${rupees(row.price)}${row.stock === "out" ? " (out of stock)" : ""}.` },
      });
    } else {
      patch(row.id, { busy: false, msg: { ok: false, text: j.message || "Could not save the price. Please try again." } });
    }
  };

  return (
    <section className="adm-sec">
      <h2>Prices &amp; stock</h2>
      <p>Change a price here and tap Save — the shop, the bag and online payment use the new price straight away. The original price is the crossed-out price shown with a discount; leave it blank if there is no discount.</p>
      {rows === null ? (
        loadErr ? (
          <p className="msg err" role="alert">Could not load the prices. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
        ) : <p>Loading prices…</p>
      ) : (
        <div className="adm-prices">
          {rows.map((r) => (
            <div className="adm-price-row" key={r.id}>
              <p className="adm-price-name">{r.name} <span>({r.id})</span>{r.overridden && <em className="badge">Price set here</em>}</p>
              <div className="adm-price-fields">
                <div>
                  <label htmlFor={`price-${r.id}`}>Price (₹)</label>
                  <input id={`price-${r.id}`} type="number" inputMode="decimal" min={1} step="any" value={r.price}
                    onChange={(e) => patch(r.id, { price: e.target.value, msg: null })} />
                </div>
                <div>
                  <label htmlFor={`orig-${r.id}`}>Original price (₹, optional)</label>
                  <input id={`orig-${r.id}`} type="number" inputMode="decimal" min={0} step="any" placeholder="No discount" value={r.originalPrice}
                    onChange={(e) => patch(r.id, { originalPrice: e.target.value, msg: null })} />
                </div>
                <div>
                  <label htmlFor={`stock-${r.id}`}>Stock</label>
                  <select id={`stock-${r.id}`} value={r.stock} onChange={(e) => patch(r.id, { stock: e.target.value as "in" | "out", msg: null })}>
                    <option value="in">In stock</option>
                    <option value="out">Out of stock</option>
                  </select>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => save(r)} disabled={r.busy}>
                  {r.busy ? "Saving…" : "Save"}
                </button>
              </div>
              {r.msg && <p className={`msg ${r.msg.ok ? "ok" : "err"}`} role="status">{r.msg.text}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
