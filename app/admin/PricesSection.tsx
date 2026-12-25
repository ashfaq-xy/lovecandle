"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Msg, TableSkeleton, TableState, post, adminFetch } from "./shared";
import { useDebouncedValue } from "@/lib/hooks";

interface Row {
  id: string;
  name: string;
  price: string;
  originalPrice: string;
  stock: "in" | "out";
  stockQty: string;
  fragranceNotes: string;
  scentStrength: string;
  roomSize: string;
  saved: { price: string; originalPrice: string; stock: "in" | "out"; stockQty: string; fragranceNotes: string; scentStrength: string; roomSize: string };
  overridden: boolean;
  busy: boolean;
  msg: Msg;
}

const rupees = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && v.trim() !== "" ? `₹${n.toLocaleString("en-IN")}` : "";
};

const isDirty = (r: Row) =>
  r.price !== r.saved.price || r.originalPrice !== r.saved.originalPrice || r.stock !== r.saved.stock || r.stockQty !== r.saved.stockQty ||
  r.fragranceNotes !== r.saved.fragranceNotes || r.scentStrength !== r.saved.scentStrength ||
  r.roomSize !== r.saved.roomSize;

export default function PricesSection() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/products")
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) { setLoadErr(true); return; }
        setRows(j.products.map((p: { id: string; name: string; price: number | null; originalPrice: number | null; stock: string; stockQty?: number | null; fragranceNotes?: string; scentStrength?: string; roomSize?: string; overridden: boolean }) => {
          const price = p.price == null ? "" : String(p.price);
          const originalPrice = p.originalPrice == null ? "" : String(p.originalPrice);
          const stock = p.stock === "out" ? "out" as const : "in" as const;
          const stockQty = p.stockQty == null ? "" : String(p.stockQty);
          const fragranceNotes = p.fragranceNotes ?? "";
          const scentStrength = p.scentStrength ?? "";
          const roomSize = p.roomSize ?? "";
          return {
            id: p.id, name: p.name, price, originalPrice, stock, stockQty,
            fragranceNotes, scentStrength, roomSize,
            saved: { price, originalPrice, stock, stockQty, fragranceNotes, scentStrength, roomSize },
            overridden: p.overridden, busy: false, msg: null,
          };
        }));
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
    let stockQty: number | null = null;
    if (row.stockQty.trim() !== "") {
      const n = Number(row.stockQty);
      if (!Number.isInteger(n) || n < 0) { patch(row.id, { msg: { ok: false, text: "Stock count must be a whole number of 0 or more. Leave it blank to not track a count." } }); return; }
      stockQty = n;
    }
    patch(row.id, { busy: true, msg: null });
    const j = await post("/api/admin/products", {
      id: row.id, price, originalPrice, stock: row.stock, stockQty,
      fragranceNotes: row.fragranceNotes, scentStrength: row.scentStrength, roomSize: row.roomSize,
    });
    if (j.ok) {
      patch(row.id, {
        busy: false, overridden: true,
        saved: {
          price: row.price, originalPrice: row.originalPrice, stock: row.stock, stockQty: row.stockQty,
          fragranceNotes: row.fragranceNotes, scentStrength: row.scentStrength, roomSize: row.roomSize,
        },
        msg: { ok: true, text: `Saved. The shop now shows ${row.name} at ${rupees(row.price)}${row.stock === "out" ? " (out of stock)" : ""}.` },
      });
    } else {
      patch(row.id, { busy: false, msg: { ok: false, text: j.message || "Could not save the price. Please try again." } });
    }
  };

  const visible = useMemo(() => {
    if (!rows) return [];
    const q = debouncedSearch.trim().toLowerCase();
    return q ? rows.filter((r) => `${r.name} ${r.id}`.toLowerCase().includes(q)) : rows;
  }, [rows, debouncedSearch]);

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Prices &amp; stock</h2>
        <p>Change a price here and tap Save — the shop, the bag and online payment use the new price straight away. The original price is the crossed-out price shown with a discount; leave it blank if there is no discount. Fragrance details filled here appear on the product page; leave them blank until the scent is confirmed. A stock count is optional: when set, paid orders reduce it automatically, low counts show “Only X left”, and zero means out of stock. Leave it blank to use the in/out switch only.</p>
        <div className="adm-toolbar">
          <div className="adm-search">
            <label htmlFor="adm-product-search">Search products</label>
            <input id="adm-product-search" type="search" placeholder="Product name or code"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {rows === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the prices. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading prices…" />
        ) : visible.length === 0 ? (
          <TableState>No products match this search.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-products-table">
              <thead>
                <tr><th>Product</th><th>Code</th><th>Price (₹)</th><th>Original price (₹)</th><th>Stock</th><th>Stock count</th><th><span className="sr-only">Save</span></th></tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Product" className="adm-product-name">
                      {r.name}
                      {r.overridden && <em className="badge">Price set here</em>}
                      {r.msg && <p className={`msg ${r.msg.ok ? "ok" : "err"} adm-row-msg`} role="status">{r.msg.text}</p>}
                      <details className="adm-fragrance">
                        <summary>Fragrance details</summary>
                        <label htmlFor={`frag-${r.id}`}>Fragrance notes</label>
                        <input id={`frag-${r.id}`} className="adm-cell-input" type="text" maxLength={200}
                          placeholder="e.g. Rose, peony and soft musk" value={r.fragranceNotes}
                          onChange={(e) => patch(r.id, { fragranceNotes: e.target.value, msg: null })} />
                        <label htmlFor={`strength-${r.id}`}>Scent strength</label>
                        <input id={`strength-${r.id}`} className="adm-cell-input" type="text" maxLength={40}
                          placeholder="e.g. Medium" value={r.scentStrength}
                          onChange={(e) => patch(r.id, { scentStrength: e.target.value, msg: null })} />
                        <label htmlFor={`room-${r.id}`}>Best for</label>
                        <input id={`room-${r.id}`} className="adm-cell-input" type="text" maxLength={60}
                          placeholder="e.g. Bedroom, study" value={r.roomSize}
                          onChange={(e) => patch(r.id, { roomSize: e.target.value, msg: null })} />
                      </details>
                    </td>
                    <td data-label="Code" className="adm-mono">{r.id}</td>
                    <td data-label="Price (₹)">
                      <label className="sr-only" htmlFor={`price-${r.id}`}>Price for {r.name} in rupees</label>
                      <input id={`price-${r.id}`} className="adm-cell-input" type="number" inputMode="decimal" min={1} step="any" value={r.price}
                        onChange={(e) => patch(r.id, { price: e.target.value, msg: null })} />
                    </td>
                    <td data-label="Original price (₹)">
                      <label className="sr-only" htmlFor={`orig-${r.id}`}>Original price for {r.name} in rupees, optional</label>
                      <input id={`orig-${r.id}`} className="adm-cell-input" type="number" inputMode="decimal" min={0} step="any" placeholder="No discount" value={r.originalPrice}
                        onChange={(e) => patch(r.id, { originalPrice: e.target.value, msg: null })} />
                    </td>
                    <td data-label="Stock">
                      <label className="sr-only" htmlFor={`stock-${r.id}`}>Stock for {r.name}</label>
                      <select id={`stock-${r.id}`} className="adm-cell-input" value={r.stock}
                        onChange={(e) => patch(r.id, { stock: e.target.value as "in" | "out", msg: null })}>
                        <option value="in">In stock</option>
                        <option value="out">Out of stock</option>
                      </select>
                    </td>
                    <td data-label="Stock count">
                      <label className="sr-only" htmlFor={`qty-${r.id}`}>Stock count for {r.name}, blank means not tracked</label>
                      <input id={`qty-${r.id}`} className="adm-cell-input" type="number" inputMode="numeric" min={0} step={1} placeholder="Not tracked" value={r.stockQty}
                        onChange={(e) => patch(r.id, { stockQty: e.target.value, msg: null })} />
                    </td>
                    <td data-label="">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => save(r)}
                        disabled={r.busy || !isDirty(r)}>
                        {r.busy ? "Saving…" : "Save"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
