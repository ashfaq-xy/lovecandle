// Pure round-2 logic (25 Dec 2026): consent gating, shop filters, bag
// progress hints, order-lookup validation, cross-sell picks, admin session
// versioning and store-settings resolution. No DB, no DOM — unit-tested
// directly in tests/round2.test.mjs.

/* ---------- Cookie / analytics consent ---------- */
export type ConsentChoice = "granted" | "denied" | null;
export const CONSENT_KEY = "lc-consent-v1";

export function parseConsent(raw: string | null | undefined): ConsentChoice {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { analytics?: unknown };
    if (j.analytics === true) return "granted";
    if (j.analytics === false) return "denied";
    return null;
  } catch {
    return raw === "granted" || raw === "denied" ? raw : null;
  }
}
export const consentRecord = (choice: "granted" | "denied", at = new Date()) =>
  JSON.stringify({ analytics: choice === "granted", at: at.toISOString(), v: 1 });
/** Analytics may load only on an explicit grant — never on null/denied. */
export const analyticsAllowed = (c: ConsentChoice) => c === "granted";

/* ---------- Shop price bands ---------- */
export type PriceBand = "all" | "under100" | "100-200" | "200plus";
export const PRICE_BANDS: Array<{ id: PriceBand; label: string }> = [
  { id: "all", label: "All prices" },
  { id: "under100", label: "Under ₹100" },
  { id: "100-200", label: "₹100–₹200" },
  { id: "200plus", label: "₹200+" },
];
export const validPriceBand = (v: string | null | undefined): PriceBand =>
  v === "under100" || v === "100-200" || v === "200plus" ? v : "all";
export function inPriceBand(price: number | null, band: PriceBand): boolean {
  if (band === "all") return true;
  if (price == null) return false;
  if (band === "under100") return price < 100;
  if (band === "100-200") return price >= 100 && price <= 200;
  return price > 200;
}

/* ---------- Occasion picks ----------
 * Suggestions only, built from the existing catalogue categories and the
 * gifting occasions already published on /gifting. Every candle can be
 * gifted for any occasion — the shop copy says so; nothing here claims a
 * candle was made for a specific occasion. */
export const OCCASIONS = ["Birthday", "Anniversary", "Wedding", "Housewarming", "Festive"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const validOccasion = (v: string | null | undefined): Occasion | "" =>
  (OCCASIONS as readonly string[]).includes(v ?? "") ? (v as Occasion) : "";

const OCCASION_CATEGORIES: Record<Exclude<Occasion, "Festive">, string[]> = {
  Birthday: ["Floral", "Sweet & Gourmand"],
  Anniversary: ["Romantic", "Floral"],
  Wedding: ["Floral", "Woody & Warm"],
  Housewarming: ["Woody & Warm", "Fresh & Clean"],
};
export function matchesOccasion(
  p: { name: string; category: string; short?: string },
  occasion: Occasion | ""
): boolean {
  if (!occasion) return true;
  if (occasion === "Festive")
    return /festive|christmas|snow/i.test(`${p.name} ${p.short ?? ""}`);
  return OCCASION_CATEGORIES[occasion].includes(p.category);
}

/* ---------- Bag progress hints ---------- */
export interface ProgressHint { kind: "coupon" | "free-delivery" | "minimum"; text: string; pct: number }
export function progressHints(opts: {
  subtotal: number;
  couponMinOrder: number; // 499
  couponValue: number; // 100
  couponApplied: boolean;
  freeAbove: number; // 0 = not configured
  minimumOrder: number; // 0 = not configured
}): ProgressHint[] {
  const hints: ProgressHint[] = [];
  const { subtotal } = opts;
  if (subtotal <= 0) return hints;
  if (!opts.couponApplied && opts.couponMinOrder > 0 && subtotal < opts.couponMinOrder) {
    const more = Math.round((opts.couponMinOrder - subtotal) * 100) / 100;
    hints.push({
      kind: "coupon",
      text: `Add ₹${more} more to use a ₹${opts.couponValue} off parcel-card coupon (orders of ₹${opts.couponMinOrder} or more).`,
      pct: Math.min(100, Math.round((subtotal / opts.couponMinOrder) * 100)),
    });
  }
  if (opts.freeAbove > 0 && subtotal < opts.freeAbove) {
    const more = Math.round((opts.freeAbove - subtotal) * 100) / 100;
    hints.push({
      kind: "free-delivery",
      text: `Add ₹${more} more for free delivery.`,
      pct: Math.min(100, Math.round((subtotal / opts.freeAbove) * 100)),
    });
  }
  if (opts.minimumOrder > 0 && subtotal < opts.minimumOrder) {
    const more = Math.round((opts.minimumOrder - subtotal) * 100) / 100;
    hints.push({
      kind: "minimum",
      text: `Add ₹${more} more to reach the ₹${opts.minimumOrder} minimum for online payment.`,
      pct: Math.min(100, Math.round((subtotal / opts.minimumOrder) * 100)),
    });
  }
  return hints;
}

/* ---------- Order lookup validation ---------- */
/** Accepts "LC-XXXXXXXX" (8 hex chars, as shown to customers). */
export function parseOrderNumber(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().toUpperCase().match(/^LC-([0-9A-F]{8})$/);
  return m ? m[1] : null;
}
export function parseLookupPhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const phone = raw.replace(/[\s-]/g, "").replace(/^\+91/, "").replace(/^91(?=[6-9]\d{9}$)/, "");
  return /^[6-9]\d{9}$/.test(phone) ? phone : null;
}
export const GENERIC_LOOKUP_ERROR =
  "We could not find an order with those details. Please check the order number and mobile number, or message us on WhatsApp.";

/* ---------- Cross-sell ("complete the set") ----------
 * Price-aware suggestions from the existing catalogue only. No bundle
 * price is invented: each candle keeps its own price. */
export function crossSell<T extends { id: string; price: number | null; stock: string; category: string }>(
  list: T[],
  opts: { excludeIds: string[]; anchorPrice: number | null; anchorCategory?: string; n?: number }
): T[] {
  const exclude = new Set(opts.excludeIds);
  const anchor = opts.anchorPrice ?? 0;
  return list
    .filter((p) => !exclude.has(p.id) && p.price != null && p.stock !== "out")
    .sort((a, b) => {
      // Prefer a different family (a set, not a duplicate), then the
      // closest complementary price at or below the anchor where possible.
      const famA = opts.anchorCategory && a.category !== opts.anchorCategory ? 0 : 1;
      const famB = opts.anchorCategory && b.category !== opts.anchorCategory ? 0 : 1;
      if (famA !== famB) return famA - famB;
      const score = (p: T) => {
        const price = p.price as number;
        return anchor > 0 && price > anchor ? 10000 + price : Math.abs(anchor - price);
      };
      return score(a) - score(b);
    })
    .slice(0, opts.n ?? 3);
}

/* ---------- Admin session versioning ---------- */
/** Token payload is "exp.version"; legacy tokens are just "exp" (version 0,
 *  accepted only while the stored version is still the initial 1, so the
 *  deploy itself never locks the owner out). */
export function parseAdminTokenPayload(payload: string): { exp: number; version: number } | null {
  const parts = payload.split(".");
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp <= 0) return null;
  if (parts.length === 1) return { exp, version: 0 };
  const version = Number(parts[1]);
  if (!Number.isInteger(version) || version < 1) return null;
  return { exp, version };
}
export const sessionVersionAccepted = (tokenVersion: number, currentVersion: number) =>
  tokenVersion === currentVersion || (tokenVersion === 0 && currentVersion <= 1);

/* ---------- Admin API origin check ---------- */
/** Same-origin check for state-changing admin requests. A missing Origin
 *  (non-browser client) is allowed — the session cookie is SameSite=Lax
 *  and still required; a present-but-foreign Origin is rejected. */
export function originAllowed(origin: string | null, host: string | null): boolean {
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/* ---------- Store settings resolution ----------
 * Owner decisions 25 Dec 2026 (Ashfaq + Isha): temporary flat ₹100
 * delivery, minimum online order ₹299, delivery free above ₹999
 * (₹1,000+). These defaults apply until the owner saves Settings in
 * admin, which writes store_defaults_v2=1; from then on the saved
 * values win exactly as entered (including no minimum / no free
 * threshold). An explicit free-delivery choice is always preserved. */
export const DEFAULT_DELIVERY_FLAT_FEE = 100;
export const DEFAULT_MINIMUM_ORDER = 299;
export const DEFAULT_FREE_ABOVE = 1000;
export interface ResolvedStoreSettings {
  delivery: { flatFee: number; freeAbove: number; configured: boolean };
  minimumOrder: number;
}
export function resolveStoreSettings(rows: Map<string, number>): ResolvedStoreSettings {
  const clean = (n: number | undefined) => (Number.isFinite(n) && (n as number) >= 0 ? (n as number) : 0);
  const ownerSaved = rows.get("store_defaults_v2") === 1;
  const flatFeeRow = clean(rows.get("delivery_flat_fee"));
  const freeAboveRow = clean(rows.get("delivery_free_above"));
  const minimumRow = clean(rows.get("minimum_order"));
  const explicitFreeDelivery =
    rows.get("delivery_configured") === 1 && flatFeeRow === 0 && freeAboveRow === 0;
  if (ownerSaved || explicitFreeDelivery) {
    return {
      delivery: {
        flatFee: flatFeeRow,
        freeAbove: freeAboveRow,
        configured: rows.get("delivery_configured") === 1 || flatFeeRow > 0 || freeAboveRow > 0,
      },
      minimumOrder: ownerSaved ? minimumRow : minimumRow > 0 ? minimumRow : DEFAULT_MINIMUM_ORDER,
    };
  }
  return {
    delivery: {
      flatFee: flatFeeRow > 0 ? flatFeeRow : DEFAULT_DELIVERY_FLAT_FEE,
      freeAbove: freeAboveRow > 0 ? freeAboveRow : DEFAULT_FREE_ABOVE,
      configured: true,
    },
    minimumOrder: minimumRow > 0 ? minimumRow : DEFAULT_MINIMUM_ORDER,
  };
}
export const DEFAULT_STORE_SETTINGS: ResolvedStoreSettings = resolveStoreSettings(new Map());
