"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Order, StatusBadge, TableState, fmtDateTime, orderStatusLabel, rupees } from "./shared";

type Filter = "all" | Order["status"];

export default function OrdersSection() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(() => {
    setLoadErr(false);
    fetch("/api/admin/orders").then((r) => r.json())
      .then((j) => { if (j.ok) setOrders(j.orders); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  const visible = useMemo(() => {
    if (!orders) return [];
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== "all" && o.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        o.customer.name, o.customer.phone, o.customer.address, o.customer.pincode,
        o.paymentId ?? "", o.coupon ?? "", orderStatusLabel(o.status),
        ...o.lines.map((l) => l.name),
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, search, filter]);

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Online orders</h2>
        <p>Every online order is saved here with the customer&apos;s delivery details, even if they do not message on WhatsApp after paying.</p>
        <div className="adm-toolbar">
          <div className="adm-search">
            <label htmlFor="adm-order-search">Search orders</label>
            <input id="adm-order-search" type="search" placeholder="Name, phone, item or payment ID"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div>
            <label htmlFor="adm-order-filter">Status</label>
            <select id="adm-order-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">All statuses</option>
              <option value="paid">Paid</option>
              <option value="created">Awaiting payment</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {orders === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the orders. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableState>Loading orders…</TableState>
        ) : orders.length === 0 ? (
          <TableState>No online orders yet.</TableState>
        ) : visible.length === 0 ? (
          <TableState>No orders match this search.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-orders-table">
              <thead><tr><th>Time</th><th>Status</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th></tr></thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.id}>
                    <td data-label="Time">{fmtDateTime(o.createdAt)}</td>
                    <td data-label="Status"><StatusBadge status={o.status} /></td>
                    <td data-label="Customer">
                      {o.customer.name}<br />{o.customer.phone}<br />
                      {o.customer.address} – {o.customer.pincode}
                    </td>
                    <td data-label="Items">
                      {o.lines.map((l) => `${l.name} × ${l.qty}`).join(", ")}
                      {o.coupon ? <><br />Coupon {o.coupon}: −{rupees(o.discount)}</> : null}
                      {o.delivery > 0 ? <><br />Delivery: {rupees(o.delivery)}</> : null}
                      {o.giftWrapFee ? <><br />Gift wrap: {rupees(o.giftWrapFee)}</> : null}
                      {o.invoiceNo ? <><br />Invoice: {o.invoiceNo}</> : null}
                      {o.shipmentStatus ? <><br />{o.shipmentStatus}</> : null}
                      {o.trackingUrl ? <><br /><a href={o.trackingUrl} target="_blank" rel="noopener noreferrer">Track shipment{o.awbCode ? ` (${o.awbCode})` : ""}</a></> : null}
                      <br />
                      <a href={`/api/admin/orders/invoice?id=${encodeURIComponent(o.id)}&type=invoice`}>Invoice PDF</a>
                      {" · "}
                      <a href={`/api/admin/orders/invoice?id=${encodeURIComponent(o.id)}&type=packing`}>Packing slip</a>
                    </td>
                    <td data-label="Total">{rupees(o.total)}</td>
                    <td data-label="Payment" className="adm-mono">{o.paymentId || "—"}</td>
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
