"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import CandleArt from "@/components/CandleArt";
import { money } from "@/lib/products";
import { wa } from "@/data/config";

type Paid = { total: number; paymentId: string; msg: string };

export default function ThankYouClient() {
  const [paid, setPaid] = useState<Paid | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("lc-paid");
      if (raw) setPaid(JSON.parse(raw) as Paid);
    } catch { /* generic thank-you below */ }
  }, []);
  return (
    <div className="wrap wl-empty" style={{ padding: "80px 0" }}>
      <div className="pa"><CandleArt lit /></div>
      <h1 style={{ fontSize: "clamp(2.4rem,5vw,4rem)" }}>Thank you.</h1>
      {paid ? (
        <>
          <p>Payment successful — {money(paid.total)} paid. Payment ID: {paid.paymentId}.</p>
          <p>One last step: confirm your order on WhatsApp so we can arrange delivery with you.</p>
          <a className="btn btn-primary" href={wa(paid.msg)} target="_blank" rel="noopener noreferrer"
             onClick={() => { try { sessionStorage.removeItem("lc-paid"); } catch { /* ignore */ } }}>
            Confirm order on WhatsApp
          </a>
        </>
      ) : (
        <>
          <p>Thank you for choosing LOVE CANDLE. We confirm every order and its delivery details with you on WhatsApp.</p>
          <a className="btn btn-primary" href={wa("Hi LOVE CANDLE! I have a question about my order.")} target="_blank" rel="noopener noreferrer">
            Message us on WhatsApp
          </a>
        </>
      )}
      <Link href="/shop" className="btn">Continue exploring the archive</Link>
    </div>
  );
}
