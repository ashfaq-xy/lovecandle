// Pure round-4 logic (25 Dec 2026): order fulfilment flow, WhatsApp
// update templates, admin analytics, GST sales register, margin
// calculator, bundle validation/pricing, notify-me waitlist validation
// and customer email templates. No DB, no DOM — unit-tested directly
// in tests/round4.test.mjs.

const round2 = (n: number) => Math.round(n * 100) / 100;
export const inr = (n: number) =>
  `₹${round2(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/* ---------- Order fulfilment flow ----------
 * Payment status (created/paid/failed) stays untouched; fulfilment is a
 * separate axis the owner moves by hand: new → packed → shipped →
 * delivered, with cancelled / returned as side exits. */
export const FULFILMENT_STATUSES = [
  "new", "packed", "shipped", "delivered", "cancelled", "returned",
] as const;
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];

export const FULFILMENT_LABELS: Record<FulfilmentStatus, string> = {
  new: "New", packed: "Packed", shipped: "Shipped",
  delivered: "Delivered", cancelled: "Cancelled", returned: "Returned",
};

export const isFulfilmentStatus = (v: unknown): v is FulfilmentStatus =>
  typeof v === "string" && (FULFILMENT_STATUSES as readonly string[]).includes(v);

/** Forward-only flow with cancel/return exits; delivered can still be
 *  returned (damage found after delivery). Same-status is a no-op. */
const TRANSITIONS: Record<FulfilmentStatus, FulfilmentStatus[]> = {
  new: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};
export function canTransition(from: FulfilmentStatus, to: FulfilmentStatus): boolean {
  return from === to || TRANSITIONS[from].includes(to);
}
export const nextStatuses = (from: FulfilmentStatus): FulfilmentStatus[] =>
  TRANSITIONS[from];

export const REFUND_STATUSES = ["none", "pending", "processed"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export const isRefundStatus = (v: unknown): v is RefundStatus =>
  typeof v === "string" && (REFUND_STATUSES as readonly string[]).includes(v);

/** Pending/abandoned follow-up: unpaid online orders older than the
 *  payment window, and WhatsApp orders never confirmed (still "new"
 *  after a day). Paid orders are never "abandoned". */
export function isFollowUpOrder(
  o: { status: string; source: string; fulfilmentStatus: string; createdAt: string },
  now = new Date()
): boolean {
  if (o.fulfilmentStatus === "cancelled" || o.fulfilmentStatus === "returned") return false;
  const ageMs = now.getTime() - new Date(o.createdAt).getTime();
  if (o.status === "created" && o.source === "online") return ageMs > 30 * 60_000;
  if (o.source === "whatsapp" && o.fulfilmentStatus === "new") return ageMs > 24 * 3600_000;
  return false;
}

/* ---------- WhatsApp customer update templates (professional English) ---------- */
export interface TemplateOrder {
  orderNumber: string;
  customerName: string;
  total: number;
  trackingUrl?: string | null;
  awbCode?: string | null;
}
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";

export function whatsappUpdateMessage(
  kind: FulfilmentStatus | "followup" | "waitlist",
  o: TemplateOrder & { productName?: string }
): string {
  const hi = `Hi ${firstName(o.customerName)}, this is LOVE CANDLE.`;
  switch (kind) {
    case "new":
      return `${hi} We have received your order ${o.orderNumber} (${inr(o.total)}). We will confirm the delivery details here before dispatch. Thank you for ordering with us.`;
    case "packed":
      return `${hi} Your order ${o.orderNumber} is packed and will be dispatched shortly. We will share the tracking details here once it ships.`;
    case "shipped":
      return `${hi} Your order ${o.orderNumber} has been shipped.${o.awbCode ? ` AWB: ${o.awbCode}.` : ""}${o.trackingUrl ? ` Track it here: ${o.trackingUrl}` : " We will share the tracking link here shortly."} Please keep your phone reachable for the delivery partner.`;
    case "delivered":
      return `${hi} Your order ${o.orderNumber} has been delivered. We hope you love it. If anything arrived damaged, please send us a photo here within 48 hours and we will replace it or refund you.`;
    case "cancelled":
      return `${hi} Your order ${o.orderNumber} has been cancelled as discussed. If you paid online, the refund will reach your original payment method within 5–7 working days.`;
    case "returned":
      return `${hi} We have received the return for order ${o.orderNumber}. Once we check the parcel, we will update you here about the replacement or refund.`;
    case "followup":
      return `${hi} We noticed order ${o.orderNumber} (${inr(o.total)}) is still incomplete. Would you like us to confirm it here on WhatsApp? We can confirm availability, delivery and the total before you pay.`;
    case "waitlist":
      return `${hi} Good news — ${o.productName ?? "the candle you asked about"} is back in stock at LOVE CANDLE. You can order it here: https://lovecandle.in/shop — or reply to this message and we will help you place the order.`;
  }
}
export const whatsappLink = (phone: string, message: string) =>
  `https://wa.me/91${phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(message)}`;

/* ---------- Admin analytics (from real orders only) ---------- */
export interface AnalyticsOrder {
  status: string; source: string; fulfilmentStatus: string;
  customerPhone: string; total: number; discount: number; coupon: string | null;
  createdAt: string; paidAt: string | null;
  lines: Array<{ id: string; name: string; qty: number; lineTotal: number }>;
}
const istDay = (iso: string) =>
  new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export function computeAnalytics(orders: AnalyticsOrder[], now = new Date()) {
  const paid = orders.filter((o) => o.status === "paid");
  const revenue = round2(paid.reduce((a, o) => a + o.total, 0));
  const byDay = new Map<string, { orders: number; revenue: number }>();
  for (const o of paid) {
    const day = istDay(o.paidAt ?? o.createdAt);
    const d = byDay.get(day) ?? { orders: 0, revenue: 0 };
    d.orders++; d.revenue = round2(d.revenue + o.total);
    byDay.set(day, d);
  }
  const byProduct = new Map<string, { id: string; name: string; qty: number; revenue: number }>();
  for (const o of paid) for (const l of o.lines) {
    const p = byProduct.get(l.id) ?? { id: l.id, name: l.name, qty: 0, revenue: 0 };
    p.qty += l.qty; p.revenue = round2(p.revenue + l.lineTotal);
    byProduct.set(l.id, p);
  }
  const byCustomer = new Map<string, number>();
  for (const o of paid) byCustomer.set(o.customerPhone, (byCustomer.get(o.customerPhone) ?? 0) + 1);
  const repeatCustomers = [...byCustomer.values()].filter((n) => n > 1).length;
  const couponOrders = paid.filter((o) => o.coupon);
  const pendingPayment = orders.filter(
    (o) => o.status === "created" && o.source === "online" && o.fulfilmentStatus !== "cancelled"
  );
  const followUp = orders.filter((o) => isFollowUpOrder(o, now));
  return {
    totalOrders: orders.length,
    paidOrders: paid.length,
    revenue,
    averageOrderValue: paid.length ? round2(revenue / paid.length) : 0,
    salesByDay: [...byDay.entries()].sort().map(([day, v]) => ({ day, ...v })).slice(-30),
    salesByProduct: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue),
    customers: byCustomer.size,
    repeatCustomers,
    couponOrders: couponOrders.length,
    couponDiscountTotal: round2(couponOrders.reduce((a, o) => a + o.discount, 0)),
    pendingPaymentCount: pendingPayment.length,
    pendingPaymentValue: round2(pendingPayment.reduce((a, o) => a + o.total, 0)),
    followUpCount: followUp.length,
    fulfilmentCounts: Object.fromEntries(
      FULFILMENT_STATUSES.map((s) => [s, orders.filter((o) => o.fulfilmentStatus === s).length])
    ) as Record<FulfilmentStatus, number>,
  };
}

/* ---------- CSV helpers + GST sales register ---------- */
export const csvCell = (v: unknown): string => {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formula injection from customer-typed fields.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const toCsv = (rows: unknown[][]): string =>
  rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

export interface GstOrder {
  invoiceNo: string | null; orderNumber: string; paidAt: string | null;
  createdAt: string; customerName: string; pincode: string;
  subtotal: number; discount: number; giftWrapFee: number;
  delivery: number; total: number; status: string;
}
/** Month-wise GST sales register for the CA: paid orders only, GST 5%
 *  (HSN 3406) split out of the GST-inclusive total. Delivery is part of
 *  the taxable supply value here; the columns reconcile to the total. */
export function gstRegisterRows(orders: GstOrder[], month: string): unknown[][] {
  const head = ["Invoice No", "Order No", "Date", "Customer", "PIN Code", "HSN",
    "Items (incl. GST)", "Discount", "Gift Wrap", "Delivery",
    "Taxable Value", "GST 5%", "CGST", "SGST", "IGST", "Invoice Total"];
  const rows: unknown[][] = [head];
  const inMonth = orders
    .filter((o) => o.status === "paid" && istDay(o.paidAt ?? o.createdAt).startsWith(month))
    .sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
  for (const o of inMonth) {
    const taxable = round2(o.total / 1.05);
    const tax = round2(o.total - taxable);
    const delhi = /^1100\d\d$/.test(o.pincode);
    const cgst = delhi ? round2(tax / 2) : 0;
    rows.push([
      o.invoiceNo ?? "", o.orderNumber, istDay(o.paidAt ?? o.createdAt),
      o.customerName, o.pincode, "3406",
      round2(o.subtotal), round2(o.discount), round2(o.giftWrapFee), round2(o.delivery),
      taxable, tax, cgst, delhi ? round2(tax - cgst) : 0, delhi ? 0 : tax,
      round2(o.total),
    ]);
  }
  return rows;
}

/* ---------- Margin calculator ----------
 * Per-product profit on one online order, with owner-editable
 * assumptions. Prices are GST-inclusive, so GST is backed out first.
 * Nothing here is applied to the shop — it only informs decisions
 * (minimum order, free-delivery threshold, bundle pricing). */
export interface MarginAssumptions {
  packaging: number;      // ₹ per order
  rtoCost: number;        // expected RTO cost per order (probability × cost)
  cac: number;            // customer acquisition cost per order
  deliveryCost: number;   // what the courier actually charges the seller
  deliveryCharged: number;// what the customer pays for delivery
  razorpayPct: number;    // payment fee % borne by the business
  gstPct: number;         // GST % inside the price
  productCostPct: number; // making cost as % of price (owner estimate)
}
export const DEFAULT_MARGIN: MarginAssumptions = {
  packaging: 15, rtoCost: 16, cac: 10, deliveryCost: 60,
  deliveryCharged: 100, razorpayPct: 2, gstPct: 5, productCostPct: 40,
};
export function marginFor(price: number, a: MarginAssumptions) {
  const gst = round2(price - price / (1 + a.gstPct / 100));
  const productCost = round2((price * a.productCostPct) / 100);
  const razorpay = round2(((price + a.deliveryCharged) * a.razorpayPct) / 100);
  const costs = round2(gst + productCost + a.packaging + a.rtoCost + a.cac +
    Math.max(0, a.deliveryCost - a.deliveryCharged) + razorpay);
  // Profit = price − all costs, where delivery only costs the seller
  // the part the customer's delivery charge does not recover.
  return { price, gst, productCost, razorpay, costs, profit: round2(price - costs) };
}
/** Break-even goods total for free delivery / minimum order decisions:
 *  smallest basket whose margin (at the blended cost %) covers the
 *  fixed per-order costs when delivery is free to the customer. */
export function breakEvenBasket(a: MarginAssumptions): number {
  const fixed = a.packaging + a.rtoCost + a.cac + a.deliveryCost;
  const keepPct = 1 - a.gstPct / 105 - a.productCostPct / 100 - a.razorpayPct / 100;
  if (keepPct <= 0) return Infinity;
  return Math.ceil(fixed / keepPct);
}

/* ---------- Bundles ---------- */
export interface BundleItem { id: string; qty: number }
export interface BundleInput { name: string; description: string; price: number; items: BundleItem[] }
export function validateBundle(raw: unknown, catalogueIds: Set<string>):
  { ok: true; bundle: BundleInput } | { ok: false; message: string } {
  const b = (raw ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ") : "";
  const description = typeof b.description === "string" ? b.description.trim().slice(0, 300) : "";
  const price = Number(b.price);
  if (name.length < 3 || name.length > 80) return { ok: false, message: "Please give the bundle a name (3–80 characters)." };
  if (!Number.isFinite(price) || price < 1 || price > 100000) return { ok: false, message: "Please set a bundle price of ₹1 or more." };
  if (!Array.isArray(b.items) || b.items.length < 2 || b.items.length > 10)
    return { ok: false, message: "A bundle needs at least 2 different candles." };
  const seen = new Set<string>();
  const items: BundleItem[] = [];
  for (const it of b.items) {
    const id = (it as { id?: unknown })?.id;
    const qty = Number((it as { qty?: unknown })?.qty);
    if (typeof id !== "string" || !catalogueIds.has(id) || seen.has(id) ||
        !Number.isInteger(qty) || qty < 1 || qty > 20)
      return { ok: false, message: "One bundle item looks wrong. Please check the candles and quantities." };
    seen.add(id); items.push({ id, qty });
  }
  return { ok: true, bundle: { name, description, price: round2(price), items } };
}
/** Bundle stock: out if any component is out; tracked count is how many
 *  whole bundles the tracked components can make (null = untracked). */
export function bundleStock(
  items: BundleItem[],
  components: Array<{ id: string; stock: string; stockQty?: number | null }>
): { stock: "in" | "out"; stockQty: number | null } {
  let qty: number | null = null;
  for (const it of items) {
    const c = components.find((x) => x.id === it.id);
    if (!c || c.stock === "out" || c.stockQty === 0) return { stock: "out", stockQty: 0 };
    if (c.stockQty != null) {
      const makeable = Math.floor(c.stockQty / it.qty);
      qty = qty == null ? makeable : Math.min(qty, makeable);
    }
  }
  return { stock: qty === 0 ? "out" : "in", stockQty: qty };
}
export const bundleSavings = (
  items: BundleItem[], priceOf: (id: string) => number | null, bundlePrice: number
): number | null => {
  let sum = 0;
  for (const it of items) {
    const p = priceOf(it.id);
    if (p == null) return null;
    sum += p * it.qty;
  }
  return round2(sum - bundlePrice);
};

/* ---------- Notify-me waitlist ---------- */
export function validateWaitlist(raw: unknown):
  { ok: true; productId: string; phone: string } | { ok: false; message: string } {
  const b = (raw ?? {}) as Record<string, unknown>;
  const productId = typeof b.productId === "string" ? b.productId.trim() : "";
  const phone = typeof b.phone === "string"
    ? b.phone.replace(/[\s-]/g, "").replace(/^\+91/, "").replace(/^91(?=[6-9]\d{9}$)/, "")
    : "";
  if (!productId) return { ok: false, message: "Something looks wrong. Please refresh the page and try again." };
  if (!/^[6-9]\d{9}$/.test(phone)) return { ok: false, message: "Please enter a valid 10-digit mobile number." };
  if (b.consent !== true)
    return { ok: false, message: "Please tick the consent box so we may message you on WhatsApp when this candle is back." };
  return { ok: true, productId, phone };
}

/* ---------- Customer email templates ----------
 * Sent only when the owner configures email (Resend) in hosting
 * settings; until then they exist for preview in admin. Professional
 * English, no tracking pixels, order facts only. */
export type EmailKind = "confirmation" | "shipped" | "delivered";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function emailTemplate(kind: EmailKind, o: TemplateOrder & {
  lines: Array<{ name: string; qty: number; lineTotal: number }>;
}): { subject: string; html: string; text: string } {
  const subjects: Record<EmailKind, string> = {
    confirmation: `Order ${o.orderNumber} confirmed — LOVE CANDLE`,
    shipped: `Order ${o.orderNumber} shipped — LOVE CANDLE`,
    delivered: `Order ${o.orderNumber} delivered — LOVE CANDLE`,
  };
  const intros: Record<EmailKind, string> = {
    confirmation: "Thank you for your order. We have received your payment and will confirm the delivery details on WhatsApp before dispatch.",
    shipped: `Your order has been shipped.${o.awbCode ? ` AWB: ${o.awbCode}.` : ""} Please keep your phone reachable for the delivery partner.`,
    delivered: "Your order has been delivered. We hope you love it. If anything arrived damaged, please send us a photo on WhatsApp within 48 hours and we will replace it or refund you.",
  };
  const linesText = o.lines.map((l) => `• ${l.name} × ${l.qty} – ${inr(l.lineTotal)}`).join("\n");
  const text = [
    `Hi ${firstName(o.customerName)},`, "", intros[kind], "",
    `Order: ${o.orderNumber}`, linesText, `Total: ${inr(o.total)}`,
    ...(kind === "shipped" && o.trackingUrl ? ["", `Track your shipment: ${o.trackingUrl}`] : []),
    "", "Track your order any time at https://lovecandle.in/order-status",
    "Questions? Message us on WhatsApp from the website.", "", "— LOVE CANDLE",
  ].join("\n");
  const html = `<!doctype html><html><body style="font-family:Georgia,serif;color:#3d2c35;background:#fdf7f9;padding:24px">` +
    `<div style="max-width:560px;margin:auto;background:#ffffff;border:1px solid #f0dde6;border-radius:16px;padding:28px">` +
    `<p style="letter-spacing:.18em;font-size:12px;color:#b0557a;margin:0">LOVE CANDLE</p>` +
    `<h1 style="font-size:22px;margin:10px 0">${esc(subjects[kind].replace(" — LOVE CANDLE", ""))}</h1>` +
    `<p>Hi ${esc(firstName(o.customerName))},</p><p>${esc(intros[kind])}</p>` +
    `<p><strong>Order:</strong> ${esc(o.orderNumber)}</p>` +
    `<ul>${o.lines.map((l) => `<li>${esc(l.name)} × ${l.qty} – ${inr(l.lineTotal)}</li>`).join("")}</ul>` +
    `<p><strong>Total: ${inr(o.total)}</strong></p>` +
    (kind === "shipped" && o.trackingUrl
      ? `<p><a href="${esc(o.trackingUrl)}" style="color:#b0557a">Track your shipment</a></p>` : "") +
    `<p>Track your order any time at <a href="https://lovecandle.in/order-status" style="color:#b0557a">lovecandle.in/order-status</a>. ` +
    `Questions? Message us on WhatsApp from the website.</p><p>— LOVE CANDLE</p></div></body></html>`;
  return { subject: subjects[kind], html, text };
}

/* ---------- Backup export safety ---------- */
/** Strip anything secret-shaped from an export payload, whatever the
 *  source rows contain. Defence in depth: exports are built from
 *  allow-listed fields, and this scrubs again before download. */
const SECRET_KEY = /(secret|token|password|api[_-]?key|hash|signature|credential)/i;
export function scrubSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubSecrets);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY.test(k)) continue;
      out[k] = scrubSecrets(v);
    }
    return out;
  }
  return value;
}
