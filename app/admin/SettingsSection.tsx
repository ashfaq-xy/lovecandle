"use client";
import { useCallback, useEffect, useState } from "react";
import { Msg, TableState, post, rupees } from "./shared";
import TwoFactorSection from "./TwoFactorSection";

export default function SettingsSection() {
  const [flatFee, setFlatFee] = useState("");
  const [freeAbove, setFreeAbove] = useState("");
  const [minimumOrder, setMinimumOrder] = useState("");
  const [notify, setNotify] = useState<{ webhook: boolean; email: boolean } | null>(null);
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [deliveryConfigured, setDeliveryConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/settings").then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setFlatFee(String(j.delivery.flatFee || ""));
          setFreeAbove(String(j.delivery.freeAbove || ""));
          setMinimumOrder(String(j.minimumOrder || ""));
          setNotify(j.notify ?? null);
          setDeliveryConfigured(Boolean(j.delivery.configured));
          setFreeDelivery(Boolean(j.delivery.configured) && !j.delivery.flatFee && !j.delivery.freeAbove);
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);
  useEffect(load, [load]);

  const saveSettings = async () => {
    const flat = flatFee.trim() === "" ? 0 : Number(flatFee);
    const free = freeAbove.trim() === "" ? 0 : Number(freeAbove);
    const minimum = minimumOrder.trim() === "" ? 0 : Number(minimumOrder);
    if (!Number.isFinite(flat) || flat < 0 || !Number.isFinite(free) || free < 0 || !Number.isFinite(minimum) || minimum < 0) {
      setSettingsMsg({ ok: false, text: "Please enter amounts of ₹0 or more." });
      return;
    }
    setSaving(true); setSettingsMsg(null);
    const j = await post("/api/admin/settings", {
      flatFee: freeDelivery ? 0 : flat,
      freeAbove: freeDelivery ? 0 : free,
      minimumOrder: minimum,
      deliveryConfigured: freeDelivery || flat > 0 || free > 0,
    });
    if (j.ok) setDeliveryConfigured(Boolean(j.delivery.configured));
    setSaving(false);
    setSettingsMsg(j.ok
      ? { ok: true, text: [
          freeDelivery
            ? "Delivery is free for every order, and online payment is open."
            : flat === 0 && free === 0
            ? "No delivery charge is set yet, so online payment stays closed and customers order on WhatsApp."
            : `Checkout now adds ${rupees(flat)} delivery${free > 0 ? `, free on orders of ${rupees(free)} or more` : ""}.`,
          minimum > 0
            ? `Online orders now need a minimum of ${rupees(minimum)}.`
            : "No minimum online order is set.",
        ].join(" ") }
      : { ok: false, text: j.message || "Could not save the delivery settings." });
  };

  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Delivery charge</h2>
        <p>
          Set the delivery charge once you know your courier rate. It is added at checkout,
          before payment. Until a charge is set here (or free delivery is chosen below),
          online payment stays closed so customers are never charged for goods before
          delivery is priced — they can still order on WhatsApp.
          {deliveryConfigured ? " Online payment is currently open." : " Online payment is currently closed."}
        </p>
        {!loaded ? <TableState>Loading delivery settings…</TableState> : (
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
            <div>
              <label htmlFor="adm-minimum-order">Minimum online order (₹, optional)</label>
              <input id="adm-minimum-order" type="number" inputMode="decimal" min={0} step="any"
                placeholder="No minimum" value={minimumOrder} onChange={(e) => setMinimumOrder(e.target.value)} />
            </div>
            <div>
              <label htmlFor="adm-free-delivery">
                <input id="adm-free-delivery" type="checkbox" checked={freeDelivery}
                  onChange={(e) => setFreeDelivery(e.target.checked)} />{" "}
                Delivery is free for every order
              </label>
            </div>
            <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
        {settingsMsg && <p className={`msg ${settingsMsg.ok ? "ok" : "err"}`} role="status">{settingsMsg.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Paid-order notifications</h2>
        <p>
          {notify && (notify.webhook || notify.email)
            ? `On — every paid order is sent to you by ${[notify.webhook && "webhook", notify.email && "email"].filter(Boolean).join(" and ")}, even if the customer never taps the WhatsApp confirmation.`
            : "Not set up yet. Until this is on, a paid order is only visible here in the admin and in the customer's WhatsApp confirmation. To switch it on, add ORDER_NOTIFY_WEBHOOK_URL (a free webhook receiver) or ORDER_NOTIFY_EMAIL with RESEND_API_KEY in Vercel environment variables, then redeploy."}
        </p>
      </section>

      <TwoFactorSection />
    </div>
  );
}
