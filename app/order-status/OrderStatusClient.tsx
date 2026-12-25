"use client";
import { useState } from "react";
import Link from "next/link";
import { money } from "@/lib/products";
import { useProducts } from "@/lib/products-context";
import { useCart } from "@/lib/cart";
import { wa } from "@/data/config";

interface OrderView {
  orderNumber: string;
  status: "created" | "paid" | "failed";
  source: "online" | "whatsapp";
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  subtotal: number; discount: number; delivery: number;
  deliveryConfigured: boolean; total: number;
  giftWrapFee?: number;
  invoiceNo?: string | null;
  fulfilmentStatus?: string;
  refundStatus?: string;
  shipmentStatus?: string | null;
  awbCode?: string | null;
  trackingUrl?: string | null;
  createdAt: string; paidAt: string | null;
}

const fulfilmentText = (o: OrderView): string | null => {
  switch (o.fulfilmentStatus) {
    case "packed": return "Your order is packed and will be dispatched shortly.";
    case "shipped": return "Your order has been shipped.";
    case "delivered": return "Your order has been delivered. If anything arrived damaged, send us a photo on WhatsApp within 48 hours.";
    case "cancelled": return "This order was cancelled. If you paid online, the refund reaches your original payment method within 5–7 working days.";
    case "returned": return o.refundStatus === "processed"
      ? "Your return is complete and the refund has been processed."
      : "We have received your return and will update you on WhatsApp about the replacement or refund.";
    default: return null;
  }
};

const statusText = (o: OrderView) =>
  fulfilmentText(o) ??
  (o.status === "paid"
    ? "Paid — your order is confirmed. We confirm delivery details on WhatsApp before dispatch."
    : o.status === "failed"
      ? "This order did not complete. If money was deducted, message us on WhatsApp and we will check it."
      : o.source === "whatsapp"
        ? "Saved — please send it to us on WhatsApp so we can confirm availability, delivery and total."
        : "Saved — payment is not completed yet. You can pay from your bag, or order on WhatsApp.");

export default function OrderStatusClient() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderView | null>(null);
  const [againMsg, setAgainMsg] = useState<string | null>(null);
  const { find } = useProducts();
  const { add, setOpen } = useCart();

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null); setOrder(null); setAgainMsg(null);
    try {
      const r = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: orderNumber.trim(), phone: phone.trim() }),
        signal: AbortSignal.timeout(15_000),
      });
      const j = await r.json().catch(() => null);
      if (j?.ok && j.order) setOrder(j.order as OrderView);
      else setMsg(j?.message || "We could not find an order with those details. Please check the order number and mobile number, or message us on WhatsApp.");
    } catch {
      setMsg("Network issue. Please check your connection and try again.");
    } finally { setBusy(false); }
  };

  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const downloadReceipt = async () => {
    if (!order) return;
    setReceiptMsg(null);
    try {
      const r = await fetch("/api/orders/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: order.orderNumber, phone: phone.trim() }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!r.ok) throw new Error("receipt failed");
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${(order.invoiceNo ?? order.orderNumber).replace(/\//g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setReceiptMsg("We could not prepare your invoice just now. Please try again, or message us on WhatsApp.");
    }
  };

  const buyAgain = () => {
    if (!order) return;
    const skipped: string[] = [];
    let added = 0;
    for (const l of order.lines) {
      const p = find(l.id);
      if (!p || p.stock === "out") { skipped.push(l.name); continue; }
      if (add(l.id, l.qty)) added++;
      else skipped.push(l.name);
    }
    setAgainMsg(
      added
        ? `Added ${added} candle${added === 1 ? "" : "s"} to your bag.${skipped.length ? ` Skipped (out of stock): ${skipped.join(", ")}.` : ""}`
        : `These candles are out of stock right now: ${skipped.join(", ")}.`
    );
    if (added) setOpen(true);
  };

  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">Order status</p>
        <h1>Track your order.</h1>
        <p className="lede">Enter your order number (for example LC-1A2B3C4D) and the mobile number used for the order.</p>
      </div>
      <form noValidate onSubmit={lookup} className="order-lookup">
        <label htmlFor="os-number">Order number</label>
        <input id="os-number" autoComplete="off" placeholder="LC-XXXXXXXX" value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value.toUpperCase())} />
        <label htmlFor="os-phone">Mobile number</label>
        <input id="os-phone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" value={phone}
          onChange={(e) => setPhone(e.target.value)} />
        <button type="submit" className="btn btn-primary" style={{ marginTop: 22 }} disabled={busy}>
          {busy ? "Checking…" : "Check order status"}
        </button>
        {msg && <p className="msg err" role="alert">{msg}</p>}
      </form>
      {order && (
        <section className="order-view" aria-live="polite">
          <h2>Order {order.orderNumber}</h2>
          <p role="status">{statusText(order)}</p>
          <p className="order-view-date">
            Placed on {new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            {order.paidAt ? ` · Paid on ${new Date(order.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}` : ""}
          </p>
          <ul className="order-view-lines">
            {order.lines.map((l) => (
              <li key={l.id}><span>{l.name} × {l.qty}</span><span>{money(l.lineTotal)}</span></li>
            ))}
          </ul>
          <div className="pay-breakdown">
            <div className="pay-line"><span>Items</span><span>{money(order.subtotal)}</span></div>
            {order.discount > 0 && <div className="pay-line"><span>Coupon discount</span><span>−{money(order.discount)}</span></div>}
            {order.giftWrapFee ? <div className="pay-line"><span>Gift wrap</span><span>{money(order.giftWrapFee)}</span></div> : null}
            <div className="pay-line"><span>Delivery</span><span>{order.deliveryConfigured ? (order.delivery > 0 ? money(order.delivery) : "Free") : "Confirmed on WhatsApp"}</span></div>
            <div className="pay-line pay-total"><span>{order.deliveryConfigured ? "Total" : "Total before delivery"}</span><strong>{money(order.total)}</strong></div>
            <p className="pay-note">All prices include GST.</p>
          </div>
          {order.trackingUrl && (
            <p role="status">
              Your parcel is on its way{order.awbCode ? ` (AWB ${order.awbCode})` : ""}.{" "}
              <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer">Track your shipment</a>
            </p>
          )}
          {!order.trackingUrl && order.shipmentStatus && <p role="status">{order.shipmentStatus}</p>}
          <div className="order-view-actions">
            <button type="button" className="btn" onClick={downloadReceipt}>
              Download invoice{order.invoiceNo ? ` (${order.invoiceNo})` : ""}
            </button>
            <button type="button" className="btn btn-primary" onClick={buyAgain}>Buy again</button>
            <a className="btn" href={wa(`Hi LOVE CANDLE! I have a question about order ${order.orderNumber}.`)} target="_blank" rel="noopener noreferrer">
              Ask on WhatsApp
            </a>
            <Link href="/shop" className="btn">Continue shopping</Link>
          </div>
          {againMsg && <p className="msg ok" role="status">{againMsg}</p>}
          {receiptMsg && <p className="msg err" role="alert">{receiptMsg}</p>}
        </section>
      )}
    </div>
  );
}
