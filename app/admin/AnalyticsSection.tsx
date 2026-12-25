"use client";
import { useEffect, useMemo, useState } from "react";
import { TableState, rupees, adminFetch, TableSkeleton } from "./shared";
import {
  DEFAULT_MARGIN, breakEvenBasket, marginFor, type MarginAssumptions,
} from "@/lib/round4-core";

interface Analytics {
  totalOrders: number; paidOrders: number; revenue: number;
  averageOrderValue: number;
  salesByDay: Array<{ day: string; orders: number; revenue: number }>;
  salesByProduct: Array<{ id: string; name: string; qty: number; revenue: number }>;
  customers: number; repeatCustomers: number;
  couponOrders: number; couponDiscountTotal: number;
  pendingPaymentCount: number; pendingPaymentValue: number;
  followUpCount: number;
  fulfilmentCounts: Record<string, number>;
  lowStock: Array<{ id: string; name: string; stockQty: number }>;
}
interface Template { kind: string; subject: string; html: string; text: string }

const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function AnalyticsSection() {
  const [a, setA] = useState<Analytics | null>(null);
  const [err, setErr] = useState(false);
  const [month, setMonth] = useState(thisMonth());
  const [assump, setAssump] = useState<MarginAssumptions>(DEFAULT_MARGIN);
  const [prices, setPrices] = useState<Array<{ id: string; name: string; price: number | null }>>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [emailOn, setEmailOn] = useState(false);

  useEffect(() => {
    adminFetch("/api/admin/analytics").then((r) => r.json())
      .then((j) => { if (j.ok) setA(j.analytics); else setErr(true); })
      .catch(() => setErr(true));
    adminFetch("/api/admin/products").then((r) => r.json())
      .then((j) => { if (j.ok) setPrices((j.products ?? []).filter((x: {id:string}) => !x.id.startsWith("BND-"))); }).catch(() => {});
    adminFetch("/api/admin/email-templates").then((r) => r.json())
      .then((j) => { if (j.ok) { setTemplates(j.templates); setEmailOn(j.configured); } })
      .catch(() => {});
  }, []);

  const breakEven = useMemo(() => breakEvenBasket(assump), [assump]);
  const num = (label: string, key: keyof MarginAssumptions, step = "1") => (
    <div>
      <label htmlFor={`margin-${key}`}>{label}</label>
      <input id={`margin-${key}`} type="number" min="0" step={step} value={assump[key]}
        onChange={(e) => setAssump((s) => ({ ...s, [key]: Number(e.target.value) || 0 }))} />
    </div>
  );

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Sales analytics</h2>
        <p>From real orders in the database only. Nothing here is estimated.</p>
        {a === null ? (
          err ? <p className="msg err" role="alert">Could not load the analytics.</p>
            : <TableSkeleton label="Loading analytics…" />
        ) : a.paidOrders === 0 ? (
          <TableState>No paid orders yet — sales, repeat customers and coupon performance will appear here after the first paid order.
            {a.pendingPaymentCount > 0 && ` ${a.pendingPaymentCount} order(s) worth ${rupees(a.pendingPaymentValue)} are awaiting payment.`}
            {a.followUpCount > 0 && ` ${a.followUpCount} order(s) need a follow-up.`}
          </TableState>
        ) : (
          <>
            <div className="adm-stat-grid">
              <div className="adm-stat"><span>Revenue (paid)</span><strong>{rupees(a.revenue)}</strong></div>
              <div className="adm-stat"><span>Paid orders</span><strong>{a.paidOrders}</strong></div>
              <div className="adm-stat"><span>Average order value</span><strong>{rupees(a.averageOrderValue)}</strong></div>
              <div className="adm-stat"><span>Customers</span><strong>{a.customers}</strong></div>
              <div className="adm-stat"><span>Repeat customers</span><strong>{a.repeatCustomers}</strong></div>
              <div className="adm-stat"><span>Coupon orders</span><strong>{a.couponOrders} (−{rupees(a.couponDiscountTotal)})</strong></div>
              <div className="adm-stat"><span>Awaiting payment</span><strong>{a.pendingPaymentCount} ({rupees(a.pendingPaymentValue)})</strong></div>
              <div className="adm-stat"><span>Needs follow-up</span><strong>{a.followUpCount}</strong></div>
            </div>
            <h3>Sales by day (last 30 days with sales)</h3>
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>Day</th><th>Orders</th><th>Revenue</th></tr></thead>
              <tbody>{a.salesByDay.map((d) => (
                <tr key={d.day}><td>{d.day}</td><td>{d.orders}</td><td>{rupees(d.revenue)}</td></tr>
              ))}</tbody>
            </table></div>
            <h3>Sales by candle</h3>
            <div className="adm-table-wrap"><table className="adm-table">
              <thead><tr><th>Candle</th><th>Quantity sold</th><th>Revenue</th></tr></thead>
              <tbody>{a.salesByProduct.map((p) => (
                <tr key={p.id}><td>{p.name}</td><td>{p.qty}</td><td>{rupees(p.revenue)}</td></tr>
              ))}</tbody>
            </table></div>
          </>
        )}
        {a && a.lowStock.length > 0 && (
          <>
            <h3>Low stock (5 or fewer)</h3>
            <ul>{a.lowStock.map((p) => <li key={p.id}>{p.name} — {p.stockQty} left</li>)}</ul>
          </>
        )}
        {a && a.lowStock.length === 0 && (
          <p className="adm-sub">Low stock: no tracked candle is at 5 or fewer. Set stock counts in Prices &amp; stock to track this.</p>
        )}
      </section>

      <section className="adm-sec">
        <h2>Exports</h2>
        <p>GST sales register for your CA, and a full data backup. Exports never contain
          passwords, keys or coupon/QR hashes.</p>
        <div className="adm-toolbar">
          <div>
            <label htmlFor="gst-month">GST register month</label>
            <input id="gst-month" type="month" value={month}
              onChange={(e) => setMonth(e.target.value)} />
          </div>
          <a className="btn btn-primary" href={`/api/admin/export?type=gst&month=${month}`}>
            Download GST register (CSV)
          </a>
          <a className="btn" href="/api/admin/export?type=backup-json">Full backup (JSON)</a>
          <a className="btn" href="/api/admin/export?type=backup-csv">Orders backup (CSV)</a>
        </div>
      </section>

      <section className="adm-sec">
        <h2>Margin calculator</h2>
        <p>Profit on one online order per candle, with editable assumptions. This only
          informs your minimum-order and free-delivery decisions — it changes nothing on the shop.</p>
        <div className="adm-toolbar">
          {num("Packaging ₹/order", "packaging")}
          {num("Expected RTO ₹/order", "rtoCost")}
          {num("CAC ₹/order", "cac")}
          {num("Courier cost to you ₹", "deliveryCost")}
          {num("Delivery charged to customer ₹", "deliveryCharged")}
          {num("Razorpay fee %", "razorpayPct", "0.1")}
          {num("GST % in price", "gstPct", "0.1")}
          {num("Making cost % of price", "productCostPct", "1")}
        </div>
        <p role="status">
          Break-even basket for free delivery: <strong>
            {Number.isFinite(breakEven) ? rupees(breakEven) : "not reachable at these assumptions"}
          </strong>. A minimum order near this figure protects small orders.
        </p>
        <div className="adm-table-wrap"><table className="adm-table">
          <thead><tr><th>Candle</th><th>Price</th><th>GST inside</th><th>All costs</th><th>Profit / order</th></tr></thead>
          <tbody>
            {prices.filter((p) => p.price != null).map((p) => {
              const m = marginFor(p.price as number, assump);
              return (
                <tr key={p.id}>
                  <td>{p.name}</td><td>{rupees(m.price)}</td><td>{rupees(m.gst)}</td>
                  <td>{rupees(m.costs)}</td>
                  <td className={m.profit >= 0 ? "adm-profit" : "adm-loss"}>
                    {m.profit >= 0 ? rupees(m.profit) : `−${rupees(-m.profit)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        {prices.length === 0 && <TableSkeleton label="Loading candle prices…" />}
      </section>

      <section className="adm-sec">
        <h2>Customer email templates</h2>
        <p>{emailOn
          ? "Email is configured: shipped/delivered emails send automatically when an order carries a customer email address."
          : "Email sending is off until it is configured in the hosting settings (Resend). WhatsApp updates remain the customer channel. Preview below uses sample order facts."}</p>
        {templates.map((t) => (
          <details key={t.kind} className="adm-template">
            <summary>{t.kind[0].toUpperCase() + t.kind.slice(1)} — {t.subject}</summary>
            <pre>{t.text}</pre>
          </details>
        ))}
      </section>
    </div>
  );
}
