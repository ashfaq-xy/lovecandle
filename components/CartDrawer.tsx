"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { money, displayName, inStock, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { wa } from "@/data/config";
import { IconClose, IconMinus, IconPlus } from "./Icons";
import ProductArt from "./ProductArt";
import PayOnline, { PENDING_PAYMENT_KEY, type PaidOrder } from "./PayOnline";
import { useFocusTrap, useScrollLock } from "@/lib/hooks";
import { progressHints } from "@/lib/round2-core";
import CrossSell from "./CrossSell";
import { productPath } from "@/lib/seo-core";

export default function CartDrawer() {
  const { find: findProduct } = useProducts();
  const { open, setOpen, items, change, remove, clear, count } = useCart();
  const [payConfigured, setPayConfigured] = useState<boolean | null>(null);
  const [thresholds, setThresholds] = useState<{ freeAbove: number; minimumOrder: number; couponValue: number; couponMinOrder: number; giftWrapFee: number; windows: { dispatchMin: number; dispatchMax: number; transitMin: number; transitMax: number } | null } | null>(null);
  const [paid, setPaid] = useState<PaidOrder | null>(null);
  const ref = useRef<HTMLElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open || payConfigured !== null) return;
    fetch("/api/payments/config").then((r) => r.json()).then((j) => {
      setPayConfigured(!!j.configured);
      setThresholds({
        freeAbove: j.delivery?.configured ? Number(j.delivery.freeAbove) || 0 : 0,
        minimumOrder: Number(j.minimumOrder) || 0,
        couponValue: Number(j.coupon?.value) || 100,
        couponMinOrder: Number(j.coupon?.minOrder) || 499,
        giftWrapFee: Number(j.giftWrapFee) || 0,
        windows: j.windows ?? null,
      });
    }).catch(() => setPayConfigured(false));
  }, [open, payConfigured]);
  const rows = items.map(i => ({ ...i, p: findProduct(i.id) })).filter((r): r is typeof r & { p: Product } => !!r.p);
  // Out-of-stock items stay visible with a flag but are excluded from
  // checkout and from the order, so they are never silently ordered.
  const orderable = rows.filter(r => inStock(r.p));
  const outOfStock = rows.length - orderable.length;
  const priced = orderable.filter(r => r.p.price != null);
  const unpriced = orderable.length - priced.length;
  const subtotal = priced.reduce((a, r) => a + (r.p.price as number) * r.q, 0);
  const [paidNotice, setPaidNotice] = useState<string | null>(null);

  // If a payment was in flight when the browser closed, check whether it
  // landed before letting the same bag be paid for again.
  useEffect(() => {
    if (!open) return;
    let pending: { razorpayOrderId?: string } | null = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || "null"); } catch { /* ignore */ }
    if (!pending?.razorpayOrderId) return;
    fetch(`/api/orders/status?razorpayOrderId=${encodeURIComponent(pending.razorpayOrderId)}`)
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

  const buildPaidMsg = (o: PaidOrder) =>
    `Hi LOVE CANDLE! I have paid online${o.orderNumber ? ` (Order ${o.orderNumber})` : ""}:\n${o.lines.map(l => `• ${l.name} × ${l.qty} – ${money(l.lineTotal)}`).join("\n")}\nSubtotal: ${money(o.subtotal)}${o.coupon ? `\nCoupon ${o.coupon}: −${money(o.discount)}` : ""}\n${o.giftWrapFee ? `Gift wrap: ${money(o.giftWrapFee)}\n` : ""}Delivery: ${o.deliveryConfigured ? (o.delivery > 0 ? money(o.delivery) : "Free") : "To be confirmed"}\nPaid: ${money(o.total)}\nPayment ID: ${o.paymentId}${o.customer ? `\n\nName: ${o.customer.name}\nPhone: ${o.customer.phone}\nAddress: ${o.customer.address} – ${o.customer.pincode}${o.customer.giftNote ? `\nGift note: ${o.customer.giftNote}` : ""}` : ""}\n\nPlease confirm my delivery details.`;
  const paidMsg = paid ? buildPaidMsg(paid) : "";
  const handlePaid = (o: PaidOrder) => {
    try {
      sessionStorage.setItem("lc-paid", JSON.stringify({ total: o.total, paymentId: o.paymentId, orderNumber: o.orderNumber, phone: o.customer?.phone ?? "", invoiceNo: o.invoiceNo ?? null, msg: buildPaidMsg(o) }));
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
                  <Link href={productPath(p)} className="dl-img" onClick={() => setOpen(false)} aria-label={`View ${displayName(p)}`}><ProductArt p={p} sizes="88px" /></Link>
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
            <footer className="drawer-f">
              {paid ? (
                <div className="pay-done" role="status">
                  <p className="pay-done-t">Payment successful — {money(paid.total)} paid.</p>
                  <p className="drawer-hint">{paid.orderNumber ? `Order ${paid.orderNumber}. ` : ""}Payment ID: {paid.paymentId}. Your order is recorded with us. Tap below to confirm your delivery details on WhatsApp.</p>
                  <a className="btn btn-primary btn-block" href={wa(paidMsg)} target="_blank" rel="noopener noreferrer" onClick={() => { clear(); setPaid(null); }}>Confirm delivery on WhatsApp</a>
                  <button type="button" className="link-btn drawer-cont" onClick={() => { clear(); setPaid(null); setOpen(false); }}>Done</button>
                </div>
              ) : (
                <>
                  <div className="drawer-sub"><span>Subtotal</span><strong>{priced.length ? money(subtotal) : "To be confirmed"}</strong></div>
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
                  <p className="drawer-hint">Prices include GST. Any delivery charge is shown before you pay, or confirmed on WhatsApp before dispatch.</p>
                  {unpriced > 0 && priced.length > 0 && <p className="drawer-hint">{unpriced} item{unpriced > 1 ? "s" : ""} will be priced when you order.</p>}
                  {outOfStock > 0 && <p className="drawer-hint" role="status">{outOfStock} out-of-stock item{outOfStock > 1 ? "s are" : " is"} not included in this order.</p>}
                  {paidNotice && <p className="msg ok" role="status">{paidNotice}</p>}
                  {orderable.length > 0 && (
                    <PayOnline
                      items={orderable.map(r => ({ id: r.id, q: r.q }))}
                      payConfigured={Boolean(payConfigured)}
                      unpricedCount={unpriced}
                      giftWrapFee={thresholds?.giftWrapFee ?? 0}
                      windows={thresholds?.windows ?? null}
                      onPaid={handlePaid}
                    />
                  )}
                  <p className="drawer-note">Pay securely online where available, or order on WhatsApp. Paid orders are confirmed as soon as payment succeeds and recorded immediately; we confirm delivery details with you on WhatsApp before dispatch.</p>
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
