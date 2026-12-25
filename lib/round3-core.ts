// Pure round-3 logic (25 Dec 2026): GST breakup, invoice numbering,
// delivery estimates, search synonyms, review validation, stock labels,
// analytics-event sanitising and launch-readiness maths. No DB, no DOM —
// unit-tested directly in tests/round3.test.mjs.

/* ---------- GST (candles: 5%, HSN 3406; prices are GST-inclusive) ---------- */
export const GST_RATE = 0.05;
export const HSN_CODE = "3406";
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Split a GST-inclusive amount into taxable value + tax. The two parts
 *  always add back to the inclusive amount exactly (paise-safe). */
export function gstBreakup(inclusive: number, rate = GST_RATE): { taxable: number; tax: number } {
  const inc = round2(Math.max(0, inclusive));
  const taxable = round2(inc / (1 + rate));
  return { taxable, tax: round2(inc - taxable) };
}

/** Intra-state (Delhi seller, Delhi buyer PIN 11xxxx) splits tax into
 *  CGST+SGST; every other state is IGST. Buyer state is judged from the
 *  PIN only — a 110001–110099 PIN is Delhi. */
export function gstHeads(pincode: string, tax: number): { cgst: number; sgst: number; igst: number } {
  const t = round2(Math.max(0, tax));
  if (/^1100\d\d$/.test(pincode.trim())) {
    const cgst = round2(t / 2);
    return { cgst, sgst: round2(t - cgst), igst: 0 };
  }
  return { cgst: 0, sgst: 0, igst: t };
}

/* ---------- Invoice numbers ----------
 * Series: LC/<financial-year>/<serial>, e.g. LC/2026-27/0001. The serial
 * comes from a database sequence, so numbers are unique and never reused;
 * the financial year is the Indian April–March year of the invoice date. */
export function financialYearLabel(date: Date): string {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1; // April = month 3
  return `${start}-${String(start + 1).slice(2)}`;
}
export const invoiceNumber = (date: Date, serial: number) =>
  `LC/${financialYearLabel(date)}/${String(Math.max(1, Math.floor(serial))).padStart(4, "0")}`;

/* ---------- Delivery estimate ----------
 * Dispatch window + transit window, both admin-set working days.
 * Defaults match the published policy: dispatch 1–2, transit 3–7 (owner decision 25 Dec 2026). */
export interface DeliveryWindows {
  dispatchMin: number; dispatchMax: number;
  transitMin: number; transitMax: number;
}
export const DEFAULT_DELIVERY_WINDOWS: DeliveryWindows = {
  dispatchMin: 1, dispatchMax: 2, transitMin: 3, transitMax: 7,
};
const clampDays = (n: unknown, fallback: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.min(60, Math.max(0, Math.round(v))) : fallback;
};
export function resolveDeliveryWindows(rows: Map<string, number>): DeliveryWindows {
  const d = DEFAULT_DELIVERY_WINDOWS;
  const w: DeliveryWindows = {
    dispatchMin: clampDays(rows.get("dispatch_min_days"), d.dispatchMin),
    dispatchMax: clampDays(rows.get("dispatch_max_days"), d.dispatchMax),
    transitMin: clampDays(rows.get("transit_min_days"), d.transitMin),
    transitMax: clampDays(rows.get("transit_max_days"), d.transitMax),
  };
  // A reversed range is a typing slip, not a promise: normalise it.
  if (w.dispatchMax < w.dispatchMin) [w.dispatchMin, w.dispatchMax] = [w.dispatchMax, w.dispatchMin];
  if (w.transitMax < w.transitMin) [w.transitMin, w.transitMax] = [w.transitMax, w.transitMin];
  return w;
}

/** Add working days (Mon–Sat; Sunday is not a working day) to a date. */
export function addWorkingDays(from: Date, days: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let left = Math.max(0, Math.round(days));
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) left--;
  }
  return d;
}
export interface DeliveryEstimate {
  minDays: number; maxDays: number;
  earliest: Date; latest: Date;
  label: string; // e.g. "5–10 working days"
  dateLabel: string; // e.g. "2 Jan – 8 Jan"
}
export function deliveryEstimate(w: DeliveryWindows, from = new Date()): DeliveryEstimate {
  const minDays = w.dispatchMin + w.transitMin;
  const maxDays = w.dispatchMax + w.transitMax;
  const earliest = addWorkingDays(from, minDays);
  const latest = addWorkingDays(from, maxDays);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return {
    minDays, maxDays, earliest, latest,
    label: minDays === maxDays ? `${minDays} working days` : `${minDays}–${maxDays} working days`,
    dateLabel: minDays === maxDays ? fmt(earliest) : `${fmt(earliest)} – ${fmt(latest)}`,
  };
}

/* ---------- Gift wrap ---------- */
/** Fee applies only when the owner has set a price above ₹0 and the
 *  customer ticked the option. Default ₹0 = option hidden, never charged. */
export const giftWrapFee = (configuredFee: number, selected: boolean) =>
  selected && Number.isFinite(configuredFee) && configuredFee > 0
    ? round2(configuredFee)
    : 0;

/* ---------- Inventory ---------- */
export const LOW_STOCK_THRESHOLD = 5;
/** Honest low-stock label: only when a real count is tracked and low. */
export function stockLabel(stock: string, stockQty: number | null | undefined): string {
  if (stock === "out" || stockQty === 0) return "Out of stock";
  if (stockQty != null && stockQty > 0 && stockQty <= LOW_STOCK_THRESHOLD)
    return `Only ${stockQty} left`;
  return "In stock";
}
export const isOrderableQty = (stockQty: number | null | undefined, qty: number) =>
  stockQty == null || qty <= stockQty;

/* ---------- Reviews ---------- */
export interface ReviewInput { rating: number; body: string; name: string }
export function validateReview(raw: unknown): ReviewInput | { error: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const rating = Number(r.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5)
    return { error: "Please choose a rating from 1 to 5 stars." };
  const body = typeof r.body === "string" ? r.body.trim().replace(/\s+/g, " ") : "";
  if (body.length < 10 || body.length > 1000)
    return { error: "Please write a few words about the candle (10–1000 characters)." };
  const name = typeof r.name === "string" ? r.name.trim().replace(/\s+/g, " ").slice(0, 60) : "";
  if (name.length < 2) return { error: "Please add the name to show with your review." };
  return { rating, body, name };
}
export function ratingSummary(ratings: number[]): { count: number; average: number } {
  const clean = ratings.filter((r) => Number.isInteger(r) && r >= 1 && r <= 5);
  if (!clean.length) return { count: 0, average: 0 };
  return {
    count: clean.length,
    average: Math.round((clean.reduce((a, b) => a + b, 0) / clean.length) * 10) / 10,
  };
}

/* ---------- Search synonyms ----------
 * Everyday words mapped to catalogue words. Only shape/occasion/family
 * words that already exist in the catalogue — no invented scents. */
export const SEARCH_SYNONYMS: Record<string, string[]> = {
  jar: ["jar"],
  rose: ["rose", "romantic"],
  gift: ["gift", "gifting"],
  birthday: ["birthday", "floral", "daisy", "peony"],
  anniversary: ["anniversary", "romantic", "rose"],
  wedding: ["wedding", "floral", "peony"],
  housewarming: ["housewarming", "jar"],
  christmas: ["christmas", "festive", "snow"],
  festive: ["festive", "christmas", "snow"],
  flower: ["flower", "floral", "peony", "daisy", "rose"],
  small: ["mini", "daisy"],
  big: ["jar", "wide"],
  premium: ["jar"],
};
export function searchMatches(query: string, haystack: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = haystack.toLowerCase();
  return q.split(/\s+/).every((word) => {
    if (hay.includes(word)) return true;
    const syns = SEARCH_SYNONYMS[word] ?? [];
    return syns.some((s) => hay.includes(s));
  });
}

/* ---------- Analytics funnel events ----------
 * Consent-gated in the client; this sanitiser is the last line: only an
 * allow-list of property keys, never PII, coupon codes or order numbers. */
export const FUNNEL_EVENTS = ["product_viewed", "added_to_bag", "checkout_started", "purchase_completed"] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];
const ALLOWED_PROPS = new Set(["product_id", "product_name", "category", "price", "quantity", "value", "item_count", "currency"]);
export function sanitizeFunnelProps(props: Record<string, unknown>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(props)) {
    if (!ALLOWED_PROPS.has(k)) continue;
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string" && v.length <= 80 && !/@/.test(v) && !/\d{10}/.test(v)) out[k] = v;
  }
  return out;
}

/* ---------- Shiprocket readiness ---------- */
export interface ShiprocketEnv {
  email?: string; password?: string; pickupLocation?: string;
  defaultWeightKg?: string; defaultLengthCm?: string;
  defaultBreadthCm?: string; defaultHeightCm?: string;
}
export function shiprocketStatus(env: ShiprocketEnv): { configured: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!env.email) missing.push("SHIPROCKET_EMAIL");
  if (!env.password) missing.push("SHIPROCKET_PASSWORD");
  if (!env.pickupLocation) missing.push("SHIPROCKET_PICKUP_LOCATION");
  const dims = [env.defaultWeightKg, env.defaultLengthCm, env.defaultBreadthCm, env.defaultHeightCm];
  if (dims.some((d) => !(Number(d) > 0)))
    missing.push("SHIPROCKET_DEFAULT_WEIGHT_KG / LENGTH_CM / BREADTH_CM / HEIGHT_CM");
  return { configured: missing.length === 0, missing };
}

/* ---------- Launch readiness ---------- */
export interface LaunchCheck { id: string; label: string; ok: boolean; detail: string; href: string }
export function launchChecks(input: {
  deliveryConfigured: boolean; deliveryFlatFee: number;
  minimumOrder: number;
  fragranceFilled: number; productCount: number;
  photosFilled: number;
  legalFilled: number; legalTotal: number;
  notifyConfigured: boolean;
  shiprocketConfigured: boolean;
  reviewsPending: number;
  giftWrapFee: number;
  stockTracked: number;
}): LaunchCheck[] {
  return [
    {
      id: "delivery", label: "Delivery charge set", href: "/admin/settings",
      ok: input.deliveryConfigured,
      detail: input.deliveryConfigured
        ? `Flat ₹${input.deliveryFlatFee} at checkout`
        : "Not set — online payment stays closed",
    },
    {
      id: "minimum", label: "Minimum online order decided", href: "/admin/settings",
      ok: true,
      detail: input.minimumOrder > 0 ? `Minimum ₹${input.minimumOrder}` : "No minimum (owner decision pending is fine)",
    },
    {
      id: "fragrance", label: "Fragrance details filled", href: "/admin/products",
      ok: input.fragranceFilled === input.productCount,
      detail: `${input.fragranceFilled}/${input.productCount} products`,
    },
    {
      id: "photos", label: "Real product photos", href: "/admin/products",
      ok: input.photosFilled === input.productCount,
      detail: `${input.photosFilled}/${input.productCount} products have photos`,
    },
    {
      id: "legal", label: "Legal / grievance fields", href: "/admin/settings",
      ok: input.legalFilled === input.legalTotal,
      detail: `${input.legalFilled}/${input.legalTotal} fields filled`,
    },
    {
      id: "notify", label: "Paid-order notification", href: "/admin/settings",
      ok: input.notifyConfigured,
      detail: input.notifyConfigured ? "Configured" : "Not configured — paid orders only show in admin",
    },
    {
      id: "shiprocket", label: "Shiprocket shipping", href: "/admin/settings",
      ok: input.shiprocketConfigured,
      detail: input.shiprocketConfigured ? "Configured" : "Not configured — manual dispatch",
    },
    {
      id: "reviews", label: "Reviews awaiting moderation", href: "/admin/reviews",
      ok: input.reviewsPending === 0,
      detail: input.reviewsPending === 0 ? "None pending" : `${input.reviewsPending} pending`,
    },
    {
      id: "giftwrap", label: "Gift wrap price decided", href: "/admin/settings",
      ok: true,
      detail: input.giftWrapFee > 0 ? `₹${input.giftWrapFee} at checkout` : "Off (₹0 — option hidden)",
    },
    {
      id: "stock", label: "Stock counts tracked", href: "/admin/products",
      ok: input.stockTracked === input.productCount,
      detail: `${input.stockTracked}/${input.productCount} products have a count`,
    },
  ];
}
