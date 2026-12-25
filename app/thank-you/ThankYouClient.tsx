"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import CandleArt from "@/components/CandleArt";
import { money } from "@/lib/products";
import { wa } from "@/data/config";

type Paid = { total: number; paymentId: string; orderNumber?: string; phone?: string; invoiceNo?: string | null; msg: string };

export default function ThankYouClient() {
  const [paid, setPaid] = useState<Paid | null>(null);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const downloadReceipt = async () => {
    if (!paid?.orderNumber || !paid.phone) return;
    setReceiptMsg(null);
    try {
      const r = await fetch("/api/orders/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: paid.orderNumber, phone: paid.phone }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!r.ok) throw new Error("receipt failed");
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${(paid.invoiceNo ?? paid.orderNumber).replace(/\//g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setReceiptMsg("We could not prepare your invoice just now. You can download it any time from the order-status page, or message us on WhatsApp.");
    }
  };
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("lc-paid");
      if (raw) setPaid(JSON.parse(raw) as Paid);
    } catch { /* generic thank-you below */ }
  }, []);
  return (
    <div className="wrap wl-empty" style={{ padding: "80px 0" }}>
      <div className="pa"><CandleArt lit /></div>
      <h1 style={{ fontSize: "clamp(2.4rem,5vw,4rem)" }}>{paid ? "Thank you." : "Order help"}</h1>
      {paid ? (
        <>
          <p>Payment successful — {money(paid.total)} paid.{paid.orderNumber ? ` Order ${paid.orderNumber}.` : ""} Payment ID: {paid.paymentId}.</p>
          <p>Your order is recorded with us. Please confirm your delivery details on WhatsApp so we can arrange dispatch.</p>
          <a className="btn btn-primary" href={wa(paid.msg)} target="_blank" rel="noopener noreferrer">
            Confirm delivery on WhatsApp
          </a>
          {paid.orderNumber && paid.phone && (
            <button type="button" className="btn" onClick={downloadReceipt}>
              Download GST invoice{paid.invoiceNo ? ` (${paid.invoiceNo})` : ""}
            </button>
          )}
          {receiptMsg && <p className="msg err" role="alert">{receiptMsg}</p>}
        </>
      ) : (
        <>
          <p>Looking for an order? Paid orders are confirmed as soon as payment succeeds, and we confirm delivery details with you on WhatsApp before dispatch. Message us with your order number or payment ID and we will check it for you.</p>
          <a className="btn btn-primary" href={wa("Hi LOVE CANDLE! I have a question about my order.")} target="_blank" rel="noopener noreferrer">
            Message us on WhatsApp
          </a>
        </>
      )}
      <Link href="/order-status" className="btn">Track your order</Link>
      <Link href="/shop" className="btn">Continue exploring the archive</Link>
    </div>
  );
}
