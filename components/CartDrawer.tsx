"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { money, displayName, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { wa } from "@/data/config";
import { IconClose, IconMinus, IconPlus } from "./Icons";
import ProductArt from "./ProductArt";
import PayOnline, { type PaidOrder } from "./PayOnline";
import { useFocusTrap, useScrollLock } from "@/lib/hooks";

export default function CartDrawer() {
  const { find: findProduct } = useProducts();
  const { open, setOpen, items, change, remove, clear, count } = useCart();
  const [payConfigured, setPayConfigured] = useState<boolean | null>(null);
  const [paid, setPaid] = useState<PaidOrder | null>(null);
  const ref = useRef<HTMLElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open || payConfigured !== null) return;
    fetch("/api/payments/config").then((r) => r.json()).then((j) => setPayConfigured(!!j.configured)).catch(() => setPayConfigured(false));
  }, [open, payConfigured]);
  const rows = items.map(i => ({ ...i, p: findProduct(i.id) })).filter((r): r is typeof r & { p: Product } => !!r.p);
  const priced = rows.filter(r => r.p.price != null);
  const unpriced = rows.length - priced.length;
  const subtotal = priced.reduce((a, r) => a + (r.p.price as number) * r.q, 0);

  useScrollLock(open);
  useFocusTrap(ref, open, () => ref.current?.querySelector<HTMLElement>(".drawer-x") ?? null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k);
  }, [open, setOpen]);

  const lines = rows.map(r => `• ${displayName(r.p)} (${r.p.id}) × ${r.q}${r.p.price != null ? " – " + money(r.p.price * r.q) : ""}`);
  const msg = `Hi LOVE CANDLE! I'd like to order:\n${lines.join("\n")}${priced.length ? `\nSubtotal: ${money(subtotal)}${unpriced ? " (+ items with prices to confirm)" : ""}` : ""}\n\nPlease confirm availability and total.`;
  const buildPaidMsg = (o: PaidOrder) =>
    `Hi LOVE CANDLE! I have paid online for my order:\n${o.lines.map(l => `• ${l.name} × ${l.qty} – ${money(l.lineTotal)}`).join("\n")}\nSubtotal: ${money(o.subtotal)}${o.coupon ? `\nCoupon ${o.coupon}: −${money(o.discount)}` : ""}\nDelivery: ${o.deliveryConfigured ? (o.delivery > 0 ? money(o.delivery) : "Free") : "To be confirmed"}\nPaid: ${money(o.total)}\nPayment ID: ${o.paymentId}\nRazorpay order: ${o.orderId}${o.customer ? `\n\nName: ${o.customer.name}\nPhone: ${o.customer.phone}\nAddress: ${o.customer.address} – ${o.customer.pincode}` : ""}\n\nPlease confirm my order and delivery details.`;
  const paidMsg = paid ? buildPaidMsg(paid) : "";
  const handlePaid = (o: PaidOrder) => {
    try {
      sessionStorage.setItem("lc-paid", JSON.stringify({ total: o.total, paymentId: o.paymentId, msg: buildPaidMsg(o) }));
      clear(); setOpen(false); router.push("/thank-you");
    } catch { setPaid(o); }
  };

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
            <p className="drawer-empty-t">Your bag is empty.</p>
            <p>When a candle catches your eye, it will wait for you here.</p>
            <Link href="/shop" className="btn btn-primary" onClick={() => setOpen(false)}>Explore the archive</Link>
          </div>
        ) : (
          <>
            <ul className="drawer-list">
              {rows.map(({ p, q }) => (
                <li key={p.id} className="dl">
                  <Link href={`/shop/${p.id}`} className="dl-img" onClick={() => setOpen(false)} aria-label={`View ${displayName(p)}`}><ProductArt p={p} sizes="88px" /></Link>
                  <div className="dl-b">
                    <Link href={`/shop/${p.id}`} className="dl-n" onClick={() => setOpen(false)}>{displayName(p)}</Link>
                    <p className="dl-c">{p.category}</p>
                    <p className="dl-p">{p.price != null ? money(p.price * q) : "Price to be confirmed"}</p>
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
            <footer className="drawer-f">
              {paid ? (
                <div className="pay-done" role="status">
                  <p className="pay-done-t">Payment successful — {money(paid.total)} paid.</p>
                  <p className="drawer-hint">Payment ID: {paid.paymentId}. Tap below to confirm your order on WhatsApp so we can arrange delivery.</p>
                  <a className="btn btn-primary btn-block" href={wa(paidMsg)} target="_blank" rel="noopener noreferrer" onClick={() => { clear(); setPaid(null); }}>Confirm order on WhatsApp</a>
                  <button type="button" className="link-btn drawer-cont" onClick={() => { clear(); setPaid(null); setOpen(false); }}>Done</button>
                </div>
              ) : (
                <>
                  <div className="drawer-sub"><span>Subtotal</span><strong>{priced.length ? money(subtotal) : "To be confirmed"}</strong></div>
                  <p className="drawer-hint">Prices include GST. Delivery charges are confirmed on WhatsApp.</p>
                  {unpriced > 0 && priced.length > 0 && <p className="drawer-hint">{unpriced} item{unpriced > 1 ? "s" : ""} will be priced when you order.</p>}
                  {payConfigured && unpriced === 0 && <PayOnline items={items} onPaid={handlePaid} />}
                  <a className={`btn ${payConfigured && unpriced === 0 ? "btn-ink" : "btn-primary"} btn-block`} href={wa(msg)} target="_blank" rel="noopener noreferrer">Order on WhatsApp</a>
                  <p className="drawer-note">{payConfigured && unpriced === 0
                    ? "Pay securely online, or order on WhatsApp. After payment, we will confirm your order and delivery details with you on WhatsApp."
                    : "We’ll confirm availability, the total including delivery, and your delivery timeline with you on WhatsApp before dispatch."}</p>
                  <button type="button" className="link-btn drawer-cont" onClick={() => setOpen(false)}>Continue browsing</button>
                </>
              )}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
