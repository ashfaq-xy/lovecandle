import "server-only";
import { orderNumberOf, saveShipment, type OrderRecord } from "./orders";
import { shiprocketStatus, type ShiprocketEnv } from "./round3-core";
import { logError } from "@/lib/log";

// Shiprocket shipping, env-configured and off by default. Nothing here
// runs until the owner creates a Shiprocket account and adds the
// credentials + parcel defaults in Vercel environment variables (steps
// are shown in admin Settings). Without them, paid orders simply stay
// on manual dispatch exactly as before.

const env = (): ShiprocketEnv => ({
  email: process.env.SHIPROCKET_EMAIL,
  password: process.env.SHIPROCKET_PASSWORD,
  pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION,
  defaultWeightKg: process.env.SHIPROCKET_DEFAULT_WEIGHT_KG,
  defaultLengthCm: process.env.SHIPROCKET_DEFAULT_LENGTH_CM,
  defaultBreadthCm: process.env.SHIPROCKET_DEFAULT_BREADTH_CM,
  defaultHeightCm: process.env.SHIPROCKET_DEFAULT_HEIGHT_CM,
});

export const shiprocketConfigured = () => shiprocketStatus(env());
const API = "https://apiv2.shiprocket.in/v1/external";

let tokenCache: { token: string; at: number } | null = null;
async function authToken(): Promise<string | null> {
  const e = env();
  if (!e.email || !e.password) return null;
  if (tokenCache && Date.now() - tokenCache.at < 9 * 24 * 60 * 60 * 1000)
    return tokenCache.token;
  const r = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: e.email, password: e.password }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => null)) as { token?: string } | null;
  if (!j?.token) return null;
  tokenCache = { token: j.token, at: Date.now() };
  return j.token;
}

/** Create a Shiprocket shipment for a paid order. Fire-and-forget from
 *  the payment paths: any failure is logged and recorded on the order,
 *  never allowed to break payment verification. Idempotent per order —
 *  an order that already has an AWB is left alone. */
export async function createShipmentForOrder(order: OrderRecord): Promise<void> {
  try {
    if (order.status !== "paid" || order.awbCode) return;
    const status = shiprocketConfigured();
    if (!status.configured) return; // gracefully off
    const e = env();
    const token = await authToken();
    if (!token) {
      await saveShipment(order.id, { status: "Shiprocket login failed — check credentials" });
      return;
    }
    const nameParts = order.customer.name.split(/\s+/);
    const body = {
      order_id: orderNumberOf(order.id),
      order_date: new Date(order.paidAt ?? order.createdAt).toISOString().slice(0, 19).replace("T", " "),
      pickup_location: e.pickupLocation,
      billing_customer_name: nameParts[0],
      billing_last_name: nameParts.slice(1).join(" ") || nameParts[0],
      billing_address: order.customer.address,
      billing_city: order.customer.city ?? "",
      billing_pincode: order.customer.pincode,
      billing_state: order.customer.state ?? "",
      billing_country: "India",
      billing_email: order.customer.email ?? "",
      billing_phone: order.customer.phone,
      shipping_is_billing: true,
      order_items: order.lines.map((l) => ({
        name: l.name,
        sku: l.id,
        units: l.qty,
        selling_price: l.qty > 0 ? Math.round((l.lineTotal / l.qty) * 100) / 100 : l.lineTotal,
        discount: 0,
        tax: 5,
        hsn: 3406,
      })),
      payment_method: "Prepaid",
      sub_total: order.total,
      length: Number(e.defaultLengthCm),
      breadth: Number(e.defaultBreadthCm),
      height: Number(e.defaultHeightCm),
      weight: Number(e.defaultWeightKg),
    };
    const r = await fetch(`${API}/orders/create/adhoc`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await r.json().catch(() => null)) as
      | { shipment_id?: number; awb_code?: string; status?: string; message?: string }
      | null;
    if (!r.ok || !j?.shipment_id) {
      logError("[shiprocket] shipment create failed", j?.message, { status: r.status });
      await saveShipment(order.id, {
        status: `Shipment could not be created (${j?.message ?? r.status}) — dispatch manually`,
      });
      return;
    }
    const awb = j.awb_code || null;
    await saveShipment(order.id, {
      status: awb ? "Shipment created — AWB assigned" : "Shipment created — AWB pending",
      awbCode: awb,
      trackingUrl: awb ? `https://shiprocket.co/tracking/${awb}` : null,
    });
  } catch (err) {
    logError("[shiprocket] shipment create error", err);
  }
}
