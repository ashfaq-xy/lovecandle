"use client";
import { useCallback, useEffect, useState } from "react";

type Msg = { ok: boolean; text: string } | null;
interface Order {
  id: string;
  razorpayOrderId: string | null;
  paymentId: string | null;
  status: "created" | "paid" | "failed";
  customer: { name: string; phone: string; address: string; pincode: string };
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  coupon: string | null;
  createdAt: string;
  paidAt: string | null;
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short",
    hour: "numeric", minute: "2-digit",
  }).format(new Date(iso));
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

export default function OrdersSection() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [flatFee, setFlatFee] = useState("");
  const [freeAbove, setFreeAbove] = useState("");
  const [settingsMsg, setSettingsMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoadErr(false);
    fetch("/api/admin/orders").then((r) => r.json())
      .then((j) => { if (j.ok) setOrders(j.orders); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
    fetch("/api/admin/settings").then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setFlatFee(String(j.delivery.flatFee || ""));
          setFreeAbove(String(j.delivery.freeAbove || ""));
        }
      })
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  const saveSettings = async () => {
    const flat = flatFee.trim() === "" ? 0 : Number(flatFee);
    const free = freeAbove.trim() === "" ? 0 : Number(freeAbove);
    if (!Number.isFinite(flat) || flat < 0 || !Number.isFinite(free) || free < 0) {
      setSettingsMsg({ ok: false, text: "Please enter delivery amounts of ₹0 or more." });
      return;
    }
    setSaving(true); setSettingsMsg(null);
    const j = await post("/api/admin/settings", { flatFee: flat, freeAbove: free });
    setSaving(false);
    setSettingsMsg(j.ok
      ? { ok: true, text: flat === 0 && free === 0
          ? "Saved. No delivery charge is set yet, so checkout will say delivery is confirmed on WhatsApp."
          : `Saved. Checkout now adds ${rupees(flat)} delivery${free > 0 ? `, free on orders of ${rupees(free)} or more` : ""}.` }
      : { ok: false, text: j.message || "Could not save the delivery settings." });
  };

  return (
    <>
      <section className="adm-sec">
        <h2>Delivery charge</h2>
        <p>
          Set the delivery charge once you know your courier rate. It is added at checkout,
          before payment. Leave both blank until then — checkout will say delivery is
          confirmed on WhatsApp, and no delivery amount will be charged online.
        </p>
        <div className="adm-row">
          <div>
            <label htmlFor="adm-delivery-fee">Delivery charge (₹)</label>
            <input id="adm-delivery-fee" type="number" inputMode="decimal" min={0} step="any"
              placeholder="Not set yet" value={flatFee} onChange={(e) => setFlatFee(e.target.value)} />
          </div>
          <div>
            <label htmlFor="adm-delivery-free">Free delivery above (₹, optional)</label>
            <input id="adm-delivery-free" type="number" inputMode="decimal" min={0} step="any"
              placeholder="No free delivery" value={freeAbove} onChange={(e) => setFreeAbove(e.target.value)} />
          </div>
          <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
        {settingsMsg && <p className={`msg ${settingsMsg.ok ? "ok" : "err"}`} role="status">{settingsMsg.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Online orders</h2>
        <p>Every online order is saved here with the customer&apos;s delivery details, even if they do not message on WhatsApp after paying.</p>
        {orders === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the orders. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <p>Loading orders…</p>
        ) : orders.length === 0 ? (
          <p>No online orders yet.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Time</th><th>Status</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{fmt(o.createdAt)}</td>
                    <td>{o.status === "paid" ? "Paid" : o.status === "failed" ? "Failed" : "Awaiting payment"}</td>
                    <td>
                      {o.customer.name}<br />{o.customer.phone}<br />
                      {o.customer.address} – {o.customer.pincode}
                    </td>
                    <td>
                      {o.lines.map((l) => `${l.name} × ${l.qty}`).join(", ")}
                      {o.coupon ? <><br />Coupon {o.coupon}: −{rupees(o.discount)}</> : null}
                      {o.delivery > 0 ? <><br />Delivery: {rupees(o.delivery)}</> : null}
                    </td>
                    <td>{rupees(o.total)}</td>
                    <td>{o.paymentId || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
