"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { money, displayName, inStock, type Product } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { wa } from "@/data/config";
import CheckoutForm, { PENDING_PAYMENT_KEY, type PaidOrder } from "@/components/CheckoutForm";
import ProductArt from "@/components/ProductArt";
import { IconMinus, IconPlus } from "@/components/Icons";
import { productPath } from "@/lib/seo-core";

interface Thresholds {
  giftWrapFee: number;
  windows: { dispatchMin: number; dispatchMax: number; transitMin: number; transitMax: number } | null;
}

export default function CheckoutClient() {
  const { find: findProduct } = useProducts();
  const { items, change, remove, clear, count } = useCart();
  const [payConfigured, setPayConfigured] = useState<boolean | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds | null>(null);
  const [paidNotice, setPaidNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => { setReady(true); }, []);

  useEffect(() => {
    fetch("/api/payments/config", { signal: AbortSignal.timeout(15_000) }).then((r) => r.json()).then((j) => {
      setPayConfigured(!!j.configured);
      setThresholds({ giftWrapFee: Number(j.giftWrapFee) || 0, windows: j.windows ?? null });
    }).catch(() => setPayConfigured(false));
  }, []);

  // If a payment was in flight when the browser closed, check whether it
  // landed before letting the same bag be paid for again.
  useEffect(() => {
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
      .catch(() => { /* leave the pending marker for the next visit */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = items.map(i => ({ ...i, p: findProduct(i.id) })).filter((r): r is typeof r & { p: Product } => !!r.p);
  const orderable = rows.filter(r => inStock(r.p));
  const outOfStock = rows.length - orderable.length;
  const priced = orderable.filter(r => r.p.price != null);
  const unpriced = orderable.length - priced.length;
  const subtotal = priced.reduce((a, r) => a + (r.p.price as number) * r.q, 0);

  const buildPaidMsg = (o: PaidOrder) =>
    `Hi LOVE CANDLE! I have paid online${o.orderNumber ? ` (Order ${o.orderNumber})` : ""}:\n${o.lines.map(l => `• ${l.name} × ${l.qty} – ${money(l.lineTotal)}`).join("\n")}\nSubtotal: ${money(o.subtotal)}${o.coupon ? `\nCoupon ${o.coupon}: −${money(o.discount)}` : ""}\n${o.giftWrapFee ? `Gift wrap: ${money(o.giftWrapFee)}\n` : ""}Delivery: ${o.deliveryConfigured ? (o.delivery > 0 ? money(o.delivery) : "Free") : "To be confirmed"}\nPaid: ${money(o.total)}\nPayment ID: ${o.paymentId}${o.customer ? `\n\nBuyer: ${o.customer.buyerName ?? o.customer.name} (${o.customer.buyerPhone ?? o.customer.phone})${o.customer.isGift ? `\nRecipient: ${o.customer.recipientName ?? o.customer.name} (${o.customer.recipientPhone ?? o.customer.phone})` : ""}\nDelivery address: ${o.customer.address} – ${o.customer.pincode}${o.customer.giftNote ? `\nGift note: ${o.customer.giftNote}` : ""}` : ""}\n\nPlease confirm my delivery details.`;

  const handlePaid = (o: PaidOrder) => {
    try {
      sessionStorage.setItem("lc-paid", JSON.stringify({
        total: o.total, paymentId: o.paymentId, orderNumber: o.orderNumber,
        phone: o.customer?.buyerPhone ?? o.customer?.phone ?? "",
        invoiceNo: o.invoiceNo ?? null, msg: buildPaidMsg(o),
      }));
    } catch { /* thank-you page still explains the next step */ }
    clear();
    router.push("/thank-you");
  };

  return (
    <div className="wrap fade">
      <div className="checkout-page">
        <h1>Checkout</h1>
        <p className="checkout-sub">Your details, delivery address and payment — all on one page.</p>
        {paidNotice && <p className="msg ok" role="status">{paidNotice}</p>}
        {!ready ? (
          <div className="checkout-skeleton" role="status" aria-label="Loading your bag…">
            <span className="sr-only">Loading your bag…</span>
            {[0, 1, 2].map((i) => <span key={i} className="checkout-skeleton-bar" aria-hidden="true" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="checkout-empty">
            <p>Your bag is empty.</p>
            <Link href="/shop" className="btn btn-primary">Explore the archive</Link>
          </div>
        ) : (
          <div className="checkout-grid">
            <section className="checkout-summary" aria-label="Order summary">
              <h2>Your order{count ? ` (${count})` : ""}</h2>
              <ul className="drawer-list checkout-list">
                {rows.map(({ p, q }) => (
                  <li key={p.id} className="dl">
                    <Link href={productPath(p)} className="dl-img" aria-hidden="true" tabIndex={-1}><ProductArt p={p} sizes="88px" /></Link>
                    <div className="dl-b">
                      <Link href={productPath(p)} className="dl-n">{displayName(p)}</Link>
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
              <div className="drawer-sub"><span>Subtotal</span><strong>{priced.length ? money(subtotal) : "To be confirmed"}</strong></div>
              <p className="drawer-hint">Prices include GST. Delivery is shown in the total before you pay.</p>
              {unpriced > 0 && priced.length > 0 && <p className="drawer-hint">{unpriced} item{unpriced > 1 ? "s" : ""} will be priced when you order.</p>}
              {outOfStock > 0 && <p className="drawer-hint" role="status">{outOfStock} out-of-stock item{outOfStock > 1 ? "s are" : " is"} not included in this order.</p>}
              <Link href="/shop" className="link-btn">Continue browsing</Link>
            </section>
            <section className="checkout-main" aria-label="Delivery and payment">
              {orderable.length > 0 ? (
                <CheckoutForm
                  items={orderable.map(r => ({ id: r.id, q: r.q }))}
                  payConfigured={Boolean(payConfigured)}
                  unpricedCount={unpriced}
                  giftWrapFee={thresholds?.giftWrapFee ?? 0}
                  windows={thresholds?.windows ?? null}
                  onPaid={handlePaid}
                />
              ) : (
                <p className="msg err" role="alert">Everything in your bag is out of stock right now. Please remove those items and choose another candle.</p>
              )}
              <p className="drawer-note">
                Pay securely online where available, or order on WhatsApp. Paid orders are
                recorded immediately; we confirm delivery details with you on WhatsApp before dispatch.
                Need help? <a href={wa("Hi LOVE CANDLE! I need help with my order.")} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
