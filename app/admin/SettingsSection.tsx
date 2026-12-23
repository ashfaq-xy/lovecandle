"use client";
import { useCallback, useEffect, useState } from "react";
import { Msg, TableState, post, rupees } from "./shared";
import TwoFactorSection from "./TwoFactorSection";

export default function SettingsSection() {
  const [flatFee, setFlatFee] = useState("");
  const [freeAbove, setFreeAbove] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/settings").then((r) => r.json())
      .then((j) => {
        if (j.ok) {
          setFlatFee(String(j.delivery.flatFee || ""));
          setFreeAbove(String(j.delivery.freeAbove || ""));
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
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
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Delivery charge</h2>
        <p>
          Set the delivery charge once you know your courier rate. It is added at checkout,
          before payment. Leave both blank until then — checkout will say delivery is
          confirmed on WhatsApp, and no delivery amount will be charged online.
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
            <button type="button" className="btn btn-primary" onClick={saveSettings} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
        {settingsMsg && <p className={`msg ${settingsMsg.ok ? "ok" : "err"}`} role="status">{settingsMsg.text}</p>}
      </section>

      <TwoFactorSection />
    </div>
  );
}
