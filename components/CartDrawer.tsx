"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCart } from "@/lib/cart";
import { money, displayName, inStock, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { IconClose, IconMinus, IconPlus } from "./Icons";
import ProductArt from "./ProductArt";
import { PENDING_PAYMENT_KEY } from "./CheckoutForm";
import { useFocusTrap, useScrollLock } from "@/lib/hooks";
import { progressHints } from "@/lib/round2-core";
import CrossSell from "./CrossSell";
import { productPath } from "@/lib/seo-core";

// Bag drawer (Round 6): items + subtotal + progress hints + Checkout
// button only. The full form lives on /checkout. One single scroll area
// (items + cross-sell) with a fixed footer — the old nested-scroll
// footer squeezed the items into a strip and rows overlapped on phones.
export default function CartDrawer() {
  const { find: findProduct } = useProducts();
  const { open, setOpen, items, change, remove, clear, count } = useCart();
  const [thresholds, setThresholds] = useState<{ freeAbove: number; minimumOrder: number; couponValue: number; couponMinOrder: number } | null>(null);
  const [paidNotice, setPaidNotice] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open || thresholds !== null) return;
    fetch("/api/payments/config", { signal: AbortSignal.timeout(15_000) }).then((r) => r.json()).then((j) => {
      setThresholds({
        freeAbove: j.delivery?.configured ? Number(j.delivery.freeAbove) || 0 : 0,
        minimumOrder: Number(j.minimumOrder) || 0,
        couponValue: Number(j.coupon?.value) || 100,
        couponMinOrder: Number(j.coupon?.minOrder) || 499,
      });
    }).catch(() => setThresholds({ freeAbove: 0, minimumOrder: 0, couponValue: 100, couponMinOrder: 499 }));
  }, [open, thresholds]);

  const rows = items.map(i => ({ ...i, p: findProduct(i.id) })).filter((r): r is typeof r & { p: Product } => !!r.p);
  // Out-of-stock items stay visible with a flag but are excluded from
  // checkout and from the order, so they are never silently ordered.
  const orderable = rows.filter(r => inStock(r.p));
  const outOfStock = rows.length - orderable.length;
  const priced = orderable.filter(r => r.p.price != null);
  const unpriced = orderable.length - priced.length;
  const subtotal = priced.reduce((a, r) => a + (r.p.price as number) * r.q, 0);

  // If a payment was in flight when the browser closed, check whether it
  // landed before letting the same bag be paid for again.
  useEffect(() => {
    if (!open) return;
    let pending: { razorpayOrderId?: string } | null = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || "null"); } catch { /* ignore */ }
    if (!pending?.razorpayOrderId) return;
    fetch(`/api/orders/status?razorpayOrderId=${encodeURIComponent(pending.razorpayOrderId)}`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => r.json())
      .then((j) => {
        if (j?.found && j.status === "paid") {
          try { localStorage.removeItem(PENDING_PAYMENT_KEY); } catch { /* ignore */ }
          clear();
          setPaidNotice(
            `Your earlier payment went through — order ${j.orderNumber} (${money(j.total)}) is recorded with us. Your bag has been cleared so you are not charged twice.`
          );
        }
      })
      .catch(() => { /* leave the pending marker for the next open */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useScrollLock(open);
  useFocusTrap(ref, open, () => ref.current?.querySelector<HTMLElement>(".drawer-x") ?? null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [open, setOpen]);

  return (
    <div className={"drawer-root" + (open ? " open" : "")} aria-hidden={!open}>
      <div className="drawer-back" onClick={() => setOpen(false)} />
      <aside ref={ref} className="drawer" role="dialog" aria-modal="true" aria-labelledby="bag-title" inert={!open ? ("" as any) : undefined}>
        <header className="drawer-h">
          <h2 id="bag-title">Your bag{count ? <span> ({count})</span> : null}</h2>
          <button type="button" className="drawer-x icon-btn" onClick={() => setOpen(false)} aria-label="Close bag"><IconClose /></button>
        </header>

        {rows.length === 0 ? (
          <div className="drawer-empty">
            {paidNotice && <p className="msg ok" role="status">{paidNotice}</p>}
            <p className="drawer-empty-t">Your bag is empty.</p>
            <p>When a candle catches your eye, it will wait for you here.</p>
            <Link href="/shop" className="btn btn-primary" onClick={() => setOpen(false)}>Explore the archive</Link>
          </div>
        ) : (
          <>
            <div className="drawer-scroll">
              <ul className="drawer-list">
                {rows.map(({ p, q }) => (
                  <li key={p.id} className="dl">
                    <Link href={productPath(p)} className="dl-img" onClick={() => setOpen(false)} aria-hidden="true" tabIndex={-1}><ProductArt p={p} sizes="88px" /></Link>
                    <div className="dl-b">
                      <Link href={productPath(p)} className="dl-n" onClick={() => setOpen(false)}>{displayName(p)}</Link>
                      <p className="dl-c">{p.category}</p>
                      <p className="dl-p">{p.price != null ? money(p.price * q) : "Price to be confirmed"}</p>
                      {!inStock(p) && <p className="dl-oos" role="status">Out of stock — not included in this order. Please remove it.</p>}
                      <div className="dl-ctl">
                        <div className="qty qty-s" role="group" aria-label={`Quantity of ${displayName(p)}`}>
                          <button type="button" onClick={() => change(p.id, -1)} aria-label={q === 1 ? `Remove ${displayName(p)}` : "Decrease quantity"}><IconMinus /></button>
                          <output aria-live="polite">{q}</output>
                          <button type="button" onClick={() => change(p.id, 1)} aria-label="Increase quantity"><IconPlus /></button>
                        </div>
                        <button type="button" className="link-btn" onClick={() => remove(p.id)} aria-label={`Remove ${displayName(p)} from bag`}>Remove</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="drawer-extra">
                {thresholds && progressHints({
                  subtotal,
                  couponMinOrder: thresholds.couponMinOrder,
                  couponValue: thresholds.couponValue,
                  couponApplied: false,
                  freeAbove: thresholds.freeAbove,
                  minimumOrder: thresholds.minimumOrder,
                }).map((h) => (
                  <div key={h.kind} className="bag-progress" role="status">
                    <p>{h.text}</p>
                    <div className="bag-progress-bar" aria-hidden="true"><span style={{ width: `${h.pct}%` }} /></div>
                  </div>
                ))}
                <CrossSell inBag />
                {unpriced > 0 && priced.length > 0 && <p className="drawer-hint">{unpriced} item{unpriced > 1 ? "s" : ""} will be priced when you order.</p>}
                {outOfStock > 0 && <p className="drawer-hint" role="status">{outOfStock} out-of-stock item{outOfStock > 1 ? "s are" : " is"} not included in this order.</p>}
                {paidNotice && <p className="msg ok" role="status">{paidNotice}</p>}
              </div>
            </div>
            <footer className="drawer-f">
              <div className="drawer-sub"><span>Subtotal</span><strong>{priced.length ? money(subtotal) : "To be confirmed"}</strong></div>
              <p className="drawer-hint">Prices include GST. Delivery is shown in the total at checkout, before you pay.</p>
              {orderable.length > 0 ? (
                <Link href="/checkout" className="btn btn-primary btn-block" onClick={() => setOpen(false)}>
                  Checkout{priced.length ? ` · ${money(subtotal)}` : ""}
                </Link>
              ) : (
                <p className="msg err" role="alert">Everything in your bag is out of stock right now.</p>
              )}
              <button type="button" className="link-btn drawer-cont" onClick={() => setOpen(false)}>Continue browsing</button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
