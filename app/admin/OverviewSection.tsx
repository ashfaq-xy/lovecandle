"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Dash, Order, StatusBadge, TableState, fmtDateTime, rupees, adminFetch, TableSkeleton } from "./shared";
import { LaunchChecklist } from "./LaunchSection";

interface Attention { text: string; href: string; cta: string }

export default function OverviewSection() {
  const [dash, setDash] = useState<Dash | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [attention, setAttention] = useState<Attention[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  const load = useCallback(() => {
    setLoadErr(false);
    const get = (url: string) => adminFetch(url).then((r) => r.json()).catch(() => ({ ok: false }));
    Promise.all([get("/api/admin/coupon"), get("/api/admin/orders"), get("/api/admin/settings"), get("/api/admin/products")])
      .then(([coupon, ord, settings, products]) => {
        if (coupon.ok) setDash(coupon); else setLoadErr(true);
        const list: Order[] = ord.ok ? ord.orders : [];
        setOrders(list);
        const items: Attention[] = [];
        const awaiting = list.filter((o) => o.status === "created").length;
        if (awaiting > 0) items.push({
          text: `${awaiting} order${awaiting === 1 ? "" : "s"} awaiting payment.`,
          href: "/admin/orders", cta: "View orders",
        });
        if (settings.ok && !(settings.delivery.flatFee > 0)) items.push({
          text: "Delivery charge is not set — checkout says delivery is confirmed on WhatsApp.",
          href: "/admin/settings", cta: "Set delivery charge",
        });
        if (products.ok) {
          const out = products.products.filter((p: { stock: string }) => p.stock === "out");
          if (out.length) items.push({
            text: `Out of stock: ${out.map((p: { name: string }) => p.name).join(", ")}.`,
            href: "/admin/products", cta: "Check stock",
          });
        }
        setAttention(items);
      })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="adm-page">
      <p className="adm-sub">
        Coupon: ₹{dash?.config.value ?? 100} off · min order ₹{dash?.config.minOrder ?? 499} · valid for {dash?.config.expiryDays ?? 30} days
      </p>

      {dash ? (
        <div className="adm-grid">
          <div className="adm-stat"><b>{dash.generated}</b><span>Cards generated</span></div>
          <div className="adm-stat"><b>{dash.scanned}</b><span>Scanned ({dash.scanRate}%)</span></div>
          <div className="adm-stat"><b>{dash.redeemed}</b><span>Redeemed ({dash.redemptionRate}%)</span></div>
          <div className="adm-stat"><b>{dash.liveCoupons}</b><span>Coupons live</span></div>
        </div>
      ) : loadErr ? (
        <p className="msg err" role="alert">Could not load the stats. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
      ) : <TableSkeleton label="Loading stats…" />}

      <section className="adm-sec">
        <h2>Needs attention</h2>
        {attention === null ? <TableState>Checking…</TableState>
          : attention.length === 0 ? <TableState>Nothing needs attention right now.</TableState>
          : (
            <ul className="adm-attention">
              {attention.map((item) => (
                <li key={item.text}>
                  <span>{item.text}</span>
                  <Link href={item.href} className="link-btn">{item.cta}</Link>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="adm-sec">
        <div className="adm-sec-head">
          <h2>Launch readiness</h2>
          <Link href="/admin/launch" className="link-btn">Full checklist</Link>
        </div>
        <LaunchChecklist />
      </section>

      <section className="adm-sec">
        <div className="adm-sec-head">
          <h2>Latest orders</h2>
          <Link href="/admin/orders" className="link-btn">All orders</Link>
        </div>
        {orders === null ? <TableSkeleton label="Loading orders…" />
          : orders.length === 0 ? <TableState>No online orders yet.</TableState>
          : (
            <div className="adm-table-wrap">
              <table className="adm-table adm-orders-table">
                <thead><tr><th>Time</th><th>Status</th><th>Customer</th><th>Items</th><th>Total</th></tr></thead>
                <tbody>
                  {orders.slice(0, 5).map((o) => (
                    <tr key={o.id}>
                      <td data-label="Time">{fmtDateTime(o.createdAt)}</td>
                      <td data-label="Status"><StatusBadge status={o.status} /></td>
                      <td data-label="Customer">{o.customer.name}<br />{o.customer.phone}</td>
                      <td data-label="Items">{o.lines.map((l) => `${l.name} × ${l.qty}`).join(", ")}</td>
                      <td data-label="Total">{rupees(o.total)}</td>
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
