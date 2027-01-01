"use client";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { categories, searchText, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { Grid } from "./ProductCard";
import Reveal from "./Reveal";
import { IconArc, IconGrid, IconSearch } from "./Icons";
import { OCCASIONS, PRICE_BANDS, inPriceBand, matchesOccasion, validOccasion, validPriceBand, type Occasion, type PriceBand } from "@/lib/round2-core";
import { searchMatches } from "@/lib/round3-core";

type View = "archive" | "grid";
const SORTS = [["new", "Newest"], ["lo", "Price: low to high"], ["hi", "Price: high to low"]] as const;
const validCat = (c: string | null) => (c && categories.includes(c) ? c : "All");

function sortList(a: Product[], sort: string) {
  return [...a].sort((x, y) =>
    sort === "lo" ? (x.price ?? 1e12) - (y.price ?? 1e12)
    : sort === "hi" ? (y.price ?? -1) - (x.price ?? -1)
    : y.added - x.added);
}

export default function ShopClient() {
  const { products } = useProducts();
  const sp = useSearchParams();
  const [mounted, setMounted] = useState(false);
  const [cat, setCat] = useState(() => validCat(sp.get("cat")));
  const [price, setPrice] = useState<PriceBand>(() => validPriceBand(sp.get("price")));
  const [occasion, setOccasion] = useState<Occasion | "">(() => validOccasion(sp.get("occasion")));
  const [q, setQ] = useState(sp.get("q") || "");
  const [sort, setSort] = useState(() => (["lo", "hi"].includes(sp.get("sort") || "") ? (sp.get("sort") as string) : "new"));
  const [view, setView] = useState<View>(sp.get("view") === "archive" ? "archive" : "grid");
  const dq = useDeferredValue(q);

  const list = useMemo(() => {
    const needle = dq.trim().toLowerCase();
    return sortList(products.filter(p =>
      (cat === "All" || p.category === cat) &&
      inPriceBand(p.price, price) &&
      matchesOccasion(p, occasion) &&
      (!needle || searchMatches(needle, searchText(p) + " gift gifting"))), sort);
  }, [cat, dq, sort, price, occasion, products]);
  const counts = useMemo(() => Object.fromEntries(categories.map(c => [c, products.filter(p => p.category === c).length])), []);

  /* ---------- URL <-> state: filters are shareable; the sheet gets its own history entry ---------- */
  const written = useRef<string | null>(null);
  useEffect(() => {
    const cur = sp.toString();
    if (cur === written.current) return;
    setCat(validCat(sp.get("cat")));
    setPrice(validPriceBand(sp.get("price")));
    setOccasion(validOccasion(sp.get("occasion")));
    setQ(sp.get("q") || "");
    if (!sp.get("v")) setView(sp.get("view") === "archive" ? "archive" : "grid");
    setSort(["lo", "hi"].includes(sp.get("sort") || "") ? (sp.get("sort") as string) : "new");
  }, [sp]);
  useEffect(() => {
    if (!mounted) return;
    const u = new URL(window.location.href);
    const set = (k: string, v: string, def: string) => (v && v !== def ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    set("cat", cat, "All"); set("q", q.trim(), ""); set("view", view, "grid"); set("sort", sort, "new"); set("price", price, "all"); set("occasion", occasion, "");
    const next = u.pathname + u.search;
    if (next !== window.location.pathname + window.location.search) { written.current = u.searchParams.toString(); window.history.replaceState(window.history.state, "", next); }
  }, [cat, q, view, sort, price, occasion, mounted]);

  useEffect(() => setMounted(true), []);

  /* ---------- sliding indicators (view toggle + category chips) ---------- */
  const segRef = useRef<HTMLDivElement>(null);
  const [segPill, setSegPill] = useState<{ x: number; w: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const btn = segRef.current?.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (btn) setSegPill({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    measure();
    const t = setTimeout(measure, 350); // after fonts settle
    window.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); clearTimeout(t); };
  }, [view, mounted]);

  const chipsRef = useRef<HTMLDivElement>(null);
  const [chipPill, setChipPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const chip = chipsRef.current?.querySelector<HTMLElement>('.chip[aria-pressed="true"]');
      if (chip) setChipPill({ x: chip.offsetLeft, y: chip.offsetTop, w: chip.offsetWidth, h: chip.offsetHeight });
    };
    measure();
    const t = setTimeout(measure, 350);
    window.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); clearTimeout(t); };
  }, [cat, mounted]);
  const clear = () => { setCat("All"); setQ(""); setPrice("all"); setOccasion(""); };

  return (
    <div className="shop">
      <div className="shop-top">
        <h1>Shop scented candles</h1>
        <div className="shop-tools">
          <div className="shop-search">
            <IconSearch width={18} height={18} />
            <label htmlFor="shop-q" className="sr-only">Search candles</label>
            <input id="shop-q" type="search" placeholder="Search candles" value={q} onChange={e => setQ(e.target.value)} autoComplete="off" />
          </div>
          <label htmlFor="shop-sort" className="sr-only">Sort candles</label>
          <select id="shop-sort" value={sort} onChange={e => setSort(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <div ref={segRef} className={"seg" + (segPill ? " pill-on" : "")} role="group" aria-label="View">
            {segPill && <span className="seg-pill" aria-hidden="true" style={{ transform: `translateX(${segPill.x}px)`, width: segPill.w }} />}
            <button type="button" aria-pressed={view === "archive"} onClick={() => setView("archive")}><IconArc /><span>Archive</span></button>
            <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}><IconGrid /><span>Grid</span></button>
          </div>
        </div>
      </div>
      <div className="shop-bar">
        <div ref={chipsRef} className={"shop-chips" + (chipPill ? " pill-on" : "")} role="group" aria-label="Scent family">
          {chipPill && <span className="chips-pill" aria-hidden="true" style={{ transform: `translate(${chipPill.x}px, ${chipPill.y}px)`, width: chipPill.w, height: chipPill.h }} />}
          {["All", ...categories].map(c => (
            <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}{c !== "All" && <sup>{counts[c]}</sup>}
            </button>
          ))}
        </div>
        <p className="shop-count" role="status" aria-live="polite">{list.length === 0 ? "No candles found" : `${list.length} candle${list.length === 1 ? "" : "s"}${cat !== "All" ? ` in ${cat}` : ""}${dq.trim() ? ` matching “${dq.trim()}”` : ""}`}</p>
      </div>
      <div className="shop-filters">
        <div className="shop-chips" role="group" aria-label="Price">
          {PRICE_BANDS.map(b => (
            <button key={b.id} type="button" className="chip" aria-pressed={price === b.id} onClick={() => setPrice(b.id)}>{b.label}</button>
          ))}
        </div>
        <div className="shop-chips" role="group" aria-label="Occasion picks">
          <button type="button" className="chip" aria-pressed={occasion === ""} onClick={() => setOccasion("")}>All occasions</button>
          {OCCASIONS.map(o => (
            <button key={o} type="button" className="chip" aria-pressed={occasion === o} onClick={() => setOccasion(o)}>{o}</button>
          ))}
        </div>
        <p className="shop-filter-note">Occasion picks are our suggestions — every candle can be gifted for any occasion.</p>
      </div>

      {!mounted ? (
          <div className="wrap shop-grid"><Grid list={list} /></div>
        )
        : list.length === 0 ? (
          <div className="shop-empty">
            <p className="shop-empty-t">Nothing matches that search.</p>
            <p>Try a shorter word, check the spelling, or remove a filter — price, occasion and scent family filters all apply together.</p>
            <p>Still stuck? Message us on WhatsApp and we will help you choose.</p>
            <button type="button" className="btn btn-primary" onClick={clear}>Clear filters</button>
          </div>
        )
        : <Reveal className="wrap shop-grid"><Grid list={list} /></Reveal>}
    </div>
  );
}
