"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Order, Pagination, StatusBadge, TableSkeleton, TableState, fmtDateTime, orderStatusLabel, post, rupees, adminFetch } from "./shared";
import { useDebouncedValue } from "@/lib/hooks";
import { ADMIN_PAGE_SIZE, pageSlice } from "@/lib/reel32-core";
import {
  FULFILMENT_LABELS, FULFILMENT_STATUSES, isFollowUpOrder, nextStatuses,
  whatsappLink, whatsappUpdateMessage, type FulfilmentStatus,
} from "@/lib/round4-core";

type Filter = "all" | Order["status"] | "followup";
const orderNumberOf = (id: string) => `LC-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
const fulfilmentOf = (o: Order): FulfilmentStatus =>
  (o.fulfilmentStatus as FulfilmentStatus) || "new";

export default function OrdersSection() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<FulfilmentStatus>("packed");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [returnDraft, setReturnDraft] = useState<Record<string, { note: string; refund: string }>>({});

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/orders").then((r) => r.json())
      .then((j) => { if (j.ok) setOrders(j.orders); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  const followUpCount = useMemo(
    () => (orders ?? []).filter((o) => isFollowUpOrder({
      status: o.status, source: o.source ?? "online",
      fulfilmentStatus: fulfilmentOf(o), createdAt: o.createdAt,
    })).length,
    [orders]
  );

  const visible = useMemo(() => {
    if (!orders) return [];
    const q = debouncedSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === "followup") {
        if (!isFollowUpOrder({
          status: o.status, source: o.source ?? "online",
          fulfilmentStatus: fulfilmentOf(o), createdAt: o.createdAt,
        })) return false;
      } else if (filter !== "all" && o.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        o.customer.name, o.customer.phone, o.customer.address, o.customer.pincode,
        o.customer.buyerName ?? "", o.customer.buyerPhone ?? "", o.customer.email ?? "",
        o.paymentId ?? "", o.coupon ?? "", orderStatusLabel(o.status),
        FULFILMENT_LABELS[fulfilmentOf(o)], orderNumberOf(o.id),
        ...o.lines.map((l) => l.name),
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, debouncedSearch, filter]);

  // Back to page 1 whenever the search/filter changes the list.
  useEffect(() => { setPage(1); }, [debouncedSearch, filter]);
  const paged = pageSlice(visible, page, ADMIN_PAGE_SIZE);

  const move = async (ids: string[], status: FulfilmentStatus,
    extra: { returnNote?: string; refundStatus?: string } = {}) => {
    setBusy(true); setMsg(null);
    const j = await post("/api/admin/operations", { ids, status, ...extra });
    setBusy(false);
    if (j.ok) {
      const skipped = (j.skipped ?? []) as Array<{ reason: string }>;
      setMsg({
        ok: skipped.length === 0,
        text: `${j.updated.length} order(s) moved to ${FULFILMENT_LABELS[status]}.` +
          (skipped.length ? ` Skipped: ${skipped.map((s) => s.reason).join(" ")}` : ""),
      });
      setSelected(new Set());
      load();
    } else {
      setMsg({ ok: false, text: j.message || "Could not update the order status." });
    }
  };

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Updates go to the buyer (who paid); delivery partner uses recipient.
  const waFor = (o: Order, kind: FulfilmentStatus | "followup") =>
    whatsappLink(o.customer.buyerPhone ?? o.customer.phone, whatsappUpdateMessage(kind, {
      orderNumber: orderNumberOf(o.id), customerName: o.customer.buyerName ?? o.customer.name,
      total: o.total, trackingUrl: o.trackingUrl, awbCode: o.awbCode,
    }));

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Orders</h2>
        <p>Every order is saved here with the customer&apos;s delivery details. Move each order
          through Packed → Shipped → Delivered, and message the customer on WhatsApp at each step.</p>
        {followUpCount > 0 && (
          <p className="msg" role="status">
            {followUpCount} order(s) need a follow-up — unpaid online orders and unconfirmed
            WhatsApp orders. <button type="button" className="link-btn"
              onClick={() => setFilter("followup")}>Show follow-ups</button>
          </p>
        )}
        <div className="adm-toolbar">
          <div className="adm-search">
            <label htmlFor="adm-order-search">Search orders</label>
            <input id="adm-order-search" type="search" placeholder="Name, phone, item or payment ID"
              value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="adm-order-filter">Payment status</label>
            <select id="adm-order-filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="all">All statuses</option>
              <option value="paid">Paid</option>
              <option value="created">Awaiting payment</option>
              <option value="failed">Failed</option>
              <option value="followup">Needs follow-up</option>
            </select>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="adm-toolbar" role="group" aria-label="Bulk status update">
            <div>
              <label htmlFor="adm-bulk-status">Move {selected.size} selected order(s) to</label>
              <select id="adm-bulk-status" value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value as FulfilmentStatus)}>
                {FULFILMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>{FULFILMENT_LABELS[s]}</option>
                ))}
              </select>
            </div>
            <button type="button" className="btn btn-primary" disabled={busy}
              onClick={() => move([...selected], bulkStatus)}>
              {busy ? "Updating…" : "Update selected"}
            </button>
            <button type="button" className="btn" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        )}
        {msg && <p className={msg.ok ? "msg ok" : "msg err"} role="status">{msg.text}</p>}

        {orders === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the orders. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading orders…" />
        ) : orders.length === 0 ? (
          <TableState>No orders yet. Paid and WhatsApp orders will appear here.</TableState>
        ) : visible.length === 0 ? (
          <TableState>No orders match this search.</TableState>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-orders-table">
              <thead><tr>
                <th><span className="sr-only">Select</span></th>
                <th>Time</th><th>Status</th><th>Customer</th><th>Items</th><th>Total</th><th>Actions</th>
              </tr></thead>
              <tbody>
                {paged.items.map((o) => {
                  const f = fulfilmentOf(o);
                  const next = nextStatuses(f);
                  const draft = returnDraft[o.id] ?? { note: o.returnNote ?? "", refund: o.refundStatus ?? "none" };
                  return (
                    <tr key={o.id}>
                      <td data-label="Select">
                        <input type="checkbox" checked={selected.has(o.id)}
                          onChange={() => toggle(o.id)}
                          aria-label={`Select order ${orderNumberOf(o.id)}`} />
                      </td>
                      <td data-label="Time">{fmtDateTime(o.createdAt)}<br />{orderNumberOf(o.id)}
                        {o.source === "whatsapp" ? <><br />WhatsApp order</> : null}</td>
                      <td data-label="Status">
                        <StatusBadge status={o.status} /><br />
                        <span className={`adm-badge adm-badge-f-${f}`}>{FULFILMENT_LABELS[f]}</span>
                        {o.refundStatus && o.refundStatus !== "none"
                          ? <><br />Refund: {o.refundStatus}</> : null}
                      </td>
                      <td data-label="Customer">
                        {o.customer.isGift ? (
                          <>Gift order<br />
                          Buyer: {o.customer.buyerName} · {o.customer.buyerPhone}
                          {o.customer.email ? <><br />{o.customer.email}</> : null}
                          <br />Recipient: {o.customer.name} · {o.customer.phone}<br /></>
                        ) : (
                          <>{o.customer.name}<br />{o.customer.phone}
                          {o.customer.email ? <><br />{o.customer.email}</> : null}<br /></>
                        )}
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
                        {o.returnNote ? <><br />Return note: {o.returnNote}</> : null}
                        <br />
                        <a href={`/api/admin/orders/invoice?id=${encodeURIComponent(o.id)}&type=invoice`}>Invoice PDF</a>
                        {" · "}
                        <a href={`/api/admin/orders/invoice?id=${encodeURIComponent(o.id)}&type=packing`}>Packing slip</a>
                      </td>
                      <td data-label="Total">{rupees(o.total)}</td>
                      <td data-label="Actions">
                        <div className="adm-actions">
                          {next.map((s) => (
                            <button key={s} type="button" className="btn" disabled={busy}
                              onClick={() => move([o.id], s)}>
                              Mark {FULFILMENT_LABELS[s].toLowerCase()}
                            </button>
                          ))}
                          <a className="btn" href={waFor(o, f)} target="_blank" rel="noopener noreferrer">
                            WhatsApp update
                          </a>
                          {isFollowUpOrder({
                            status: o.status, source: o.source ?? "online",
                            fulfilmentStatus: f, createdAt: o.createdAt,
                          }) && (
                            <a className="btn" href={waFor(o, "followup")} target="_blank" rel="noopener noreferrer">
                              WhatsApp follow-up
                            </a>
                          )}
                        </div>
                        {(f === "returned" || next.includes("returned")) && (
                          <div className="adm-return">
                            <label htmlFor={`ret-note-${o.id}`}>Return / damage note</label>
                            <input id={`ret-note-${o.id}`} value={draft.note}
                              placeholder="e.g. Jar cracked, photo received"
                              onChange={(e) => setReturnDraft((d) => ({
                                ...d, [o.id]: { ...draft, note: e.target.value },
                              }))} />
                            <label htmlFor={`ret-refund-${o.id}`}>Refund status</label>
                            <select id={`ret-refund-${o.id}`} value={draft.refund}
                              onChange={(e) => setReturnDraft((d) => ({
                                ...d, [o.id]: { ...draft, refund: e.target.value },
                              }))}>
                              <option value="none">No refund</option>
                              <option value="pending">Refund pending</option>
                              <option value="processed">Refund processed</option>
                            </select>
                            <button type="button" className="btn" disabled={busy}
                              onClick={() => move([o.id], "returned", {
                                returnNote: draft.note, refundStatus: draft.refund,
                              })}>
                              Save return details
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {orders !== null && visible.length > 0 && (
          <Pagination total={visible.length} page={paged.page} perPage={ADMIN_PAGE_SIZE}
            onPage={setPage} noun="orders" />
        )}
      </section>
    </div>
  );
}
