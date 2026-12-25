"use client";
import { useCallback, useEffect, useState } from "react";
import { Msg, TableState, post, rupees, adminFetch, TableSkeleton } from "./shared";
import TwoFactorSection from "./TwoFactorSection";

export default function SettingsSection() {
  const [flatFee, setFlatFee] = useState("");
  const [freeAbove, setFreeAbove] = useState("");
  const [minimumOrder, setMinimumOrder] = useState("");
  const [giftWrapFee, setGiftWrapFee] = useState("");
  const [windows, setWindows] = useState({ dispatchMin: "1", dispatchMax: "2", transitMin: "3", transitMax: "7" });
  const [shiprocket, setShiprocket] = useState<{ configured: boolean; missing: string[] } | null>(null);
  const [notify, setNotify] = useState<{ webhook: boolean; email: boolean } | null>(null);
  const [freeDelivery, setFreeDelivery] = useState(false);
  const [deliveryConfigured, setDeliveryConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [legal, setLegal] = useState({
    legalName: "", grievanceOfficerName: "", grievanceOfficerDesignation: "",
    grievanceOfficerContact: "", nodalContact: "", dataContact: "", countryOfOrigin: "",
  });
  const [legalMsg, setLegalMsg] = useState<Msg>(null);
  const [savingLegal, setSavingLegal] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    adminFetch("/api/admin/settings").then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setFlatFee(String(j.delivery.flatFee || ""));
          setFreeAbove(String(j.delivery.freeAbove || ""));
          setMinimumOrder(String(j.minimumOrder || ""));
          setNotify(j.notify ?? null);
          setGiftWrapFee(j.giftWrapFee ? String(j.giftWrapFee) : "");
          if (j.windows) setWindows({
            dispatchMin: String(j.windows.dispatchMin), dispatchMax: String(j.windows.dispatchMax),
            transitMin: String(j.windows.transitMin), transitMax: String(j.windows.transitMax),
          });
          setShiprocket(j.shiprocket ?? null);
          setDeliveryConfigured(Boolean(j.delivery.configured));
          setFreeDelivery(Boolean(j.delivery.configured) && !j.delivery.flatFee && !j.delivery.freeAbove);
          if (j.legal) setLegal((prev) => ({ ...prev, ...j.legal }));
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
    const wrap = giftWrapFee.trim() === "" ? 0 : Number(giftWrapFee);
    if (!Number.isFinite(wrap) || wrap < 0) {
      setSettingsMsg({ ok: false, text: "Please enter a gift wrap price of ₹0 or more. Leave it blank to keep gift wrap off." });
      return;
    }
    const j = await post("/api/admin/settings", {
      flatFee: freeDelivery ? 0 : flat,
      freeAbove: freeDelivery ? 0 : free,
      minimumOrder: minimum,
      deliveryConfigured: freeDelivery || flat > 0 || free > 0,
      giftWrapFee: wrap,
      windows: {
        dispatchMin: Number(windows.dispatchMin), dispatchMax: Number(windows.dispatchMax),
        transitMin: Number(windows.transitMin), transitMax: Number(windows.transitMax),
      },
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
        {!loaded ? <TableSkeleton label="Loading delivery settings…" /> : (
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
            <div>
              <label htmlFor="adm-gift-wrap">Gift wrap price (₹, optional)</label>
              <input id="adm-gift-wrap" type="number" inputMode="decimal" min={0} step="any"
                placeholder="Off — option hidden" value={giftWrapFee} onChange={(e) => setGiftWrapFee(e.target.value)} />
            </div>
            <div>
              <label htmlFor="adm-dispatch-min">Dispatch time (working days, from–to)</label>
              <input id="adm-dispatch-min" type="number" inputMode="numeric" min={0} max={60}
                value={windows.dispatchMin} onChange={(e) => setWindows({ ...windows, dispatchMin: e.target.value })} />
              <label className="sr-only" htmlFor="adm-dispatch-max">Dispatch time, up to (working days)</label>
              <input id="adm-dispatch-max" type="number" inputMode="numeric" min={0} max={60}
                value={windows.dispatchMax} onChange={(e) => setWindows({ ...windows, dispatchMax: e.target.value })} />
            </div>
            <div>
              <label htmlFor="adm-transit-min">Delivery transit time (working days, from–to)</label>
              <input id="adm-transit-min" type="number" inputMode="numeric" min={0} max={60}
                value={windows.transitMin} onChange={(e) => setWindows({ ...windows, transitMin: e.target.value })} />
              <label className="sr-only" htmlFor="adm-transit-max">Delivery transit time, up to (working days)</label>
              <input id="adm-transit-max" type="number" inputMode="numeric" min={0} max={60}
                value={windows.transitMax} onChange={(e) => setWindows({ ...windows, transitMax: e.target.value })} />
            </div>
            <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
        {settingsMsg && <p className={`msg ${settingsMsg.ok ? "ok" : "err"}`} role="status">{settingsMsg.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Legal and grievance details</h2>
        <p>
          These appear in the footer, contact, terms, privacy and product pages only when
          filled in. Leave a field blank to hide it. The grievance officer name, designation
          and contact are required for launch under the E-Commerce Rules.
        </p>
        <div className="adm-row">
          {([
            ["legalName", "Legal / proprietor name", "As registered"],
            ["grievanceOfficerName", "Grievance officer name", "Full name"],
            ["grievanceOfficerDesignation", "Grievance officer designation", "For example Proprietor"],
            ["grievanceOfficerContact", "Grievance officer contact", "Email and/or phone"],
            ["nodalContact", "Nodal contact person", "Name and contact"],
            ["dataContact", "Data protection contact", "Name and contact for privacy questions"],
            ["countryOfOrigin", "Country of origin", "Shown on product pages when filled"],
          ] as const).map(([key, label, placeholder]) => (
            <div key={key}>
              <label htmlFor={`adm-legal-${key}`}>{label}</label>
              <input id={`adm-legal-${key}`} placeholder={placeholder} value={legal[key]}
                onChange={(e) => setLegal((prev) => ({ ...prev, [key]: e.target.value }))} />
            </div>
          ))}
          <button type="button" className="btn btn-primary" disabled={savingLegal || !loaded}
            onClick={async () => {
              setSavingLegal(true); setLegalMsg(null);
              const j = await post("/api/admin/settings", {
                flatFee: freeDelivery ? 0 : Number(flatFee) || 0,
                freeAbove: freeDelivery ? 0 : Number(freeAbove) || 0,
                minimumOrder: Number(minimumOrder) || 0,
                deliveryConfigured: deliveryConfigured,
                giftWrapFee: giftWrapFee.trim() === "" ? 0 : Number(giftWrapFee) || 0,
                windows: {
                  dispatchMin: Number(windows.dispatchMin), dispatchMax: Number(windows.dispatchMax),
                  transitMin: Number(windows.transitMin), transitMax: Number(windows.transitMax),
                },
                legal,
              });
              setSavingLegal(false);
              setLegalMsg(j.ok
                ? { ok: true, text: "Legal details saved. They now show on the site wherever they apply." }
                : { ok: false, text: j.message || "Could not save the legal details." });
            }}>
            {savingLegal ? "Saving…" : "Save legal details"}
          </button>
        </div>
        {legalMsg && <p className={`msg ${legalMsg.ok ? "ok" : "err"}`} role="status">{legalMsg.text}</p>}
      </section>

      <section className="adm-sec">
        <h2>Paid-order notifications</h2>
        <p>
          {notify && (notify.webhook || notify.email)
            ? `On — every paid order is sent to you by ${[notify.webhook && "webhook", notify.email && "email"].filter(Boolean).join(" and ")}, even if the customer never taps the WhatsApp confirmation.`
            : "Not set up yet. Until this is on, a paid order is only visible here in the admin and in the customer's WhatsApp confirmation. To switch it on, add ORDER_NOTIFY_WEBHOOK_URL (a free webhook receiver) or ORDER_NOTIFY_EMAIL with RESEND_API_KEY in Vercel environment variables, then redeploy."}
        </p>
      </section>

      <section className="adm-sec">
        <h2>Shiprocket shipping</h2>
        {shiprocket?.configured ? (
          <p>On — a shipment is created automatically for every paid order, and the tracking link appears in the order and on the customer&apos;s order-status page.</p>
        ) : (
          <>
            <p>
              Not set up yet — orders are dispatched manually, exactly as now. To switch it on:
            </p>
            <ol>
              <li>Create a Shiprocket account and add your pickup address; note the pickup location nickname.</li>
              <li>In Vercel → Project → Settings → Environment Variables (Production), add
                SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (your Shiprocket login),
                SHIPROCKET_PICKUP_LOCATION (the nickname), and your standard parcel size:
                SHIPROCKET_DEFAULT_WEIGHT_KG, SHIPROCKET_DEFAULT_LENGTH_CM,
                SHIPROCKET_DEFAULT_BREADTH_CM, SHIPROCKET_DEFAULT_HEIGHT_CM.</li>
              <li>Redeploy. Paid orders will then create shipments automatically; no code change is needed.</li>
            </ol>
            {shiprocket && shiprocket.missing.length > 0 && (
              <p>Still missing: {shiprocket.missing.join(", ")}.</p>
            )}
          </>
        )}
      </section>

      <TwoFactorSection />
    </div>
  );
}
