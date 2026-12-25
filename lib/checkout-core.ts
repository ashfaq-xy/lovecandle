// Shared checkout validation (Round 6). Pure and framework-free so the
// browser form and the server enforce exactly the same rules, and unit
// tests can cover every field without a database.
//
// Shape accepted from the checkout page:
//   buyerName, buyerPhone, email?, isGift, recipientName?, recipientPhone?,
//   giftNote?, house, street, landmark?, city, state, pincode,
//   marketingConsent?, giftWrap?
// Legacy shape (pre-Round-6 clients / saved payloads) is still accepted:
//   name, phone, address, pincode — treated as buyer = recipient with the
//   free-text address kept whole.
//
// The normalised value keeps `name`/`phone`/`address`/`pincode` as the
// DELIVERY (recipient) identity plus the composed one-line address, so
// every existing surface (admin, invoice, packing slip, Shiprocket,
// order lookup) keeps working unchanged. Buyer + structured parts ride
// alongside for the new columns.

export interface CheckoutCustomer {
  // Delivery identity (recipient when gift, buyer otherwise).
  name: string;
  phone: string;
  address: string; // composed one-line delivery address
  pincode: string;
  // Buyer (who paid / who we contact about payment or delivery issues).
  buyerName: string;
  buyerPhone: string;
  email?: string;
  isGift: boolean;
  recipientName?: string;
  recipientPhone?: string;
  // Structured address parts (empty strings on legacy orders).
  house: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  giftNote?: string;
  marketingConsent?: boolean;
  giftWrap?: boolean;
}

export type CheckoutField =
  | "buyerName" | "buyerPhone" | "email"
  | "recipientName" | "recipientPhone"
  | "house" | "street" | "landmark" | "city" | "state" | "pincode";

export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

const clean = (v: unknown, max = 300): string =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";

export const normalisePhone = (v: unknown): string => {
  const raw = typeof v === "string" ? v.replace(/[\s-]/g, "") : "";
  return raw.replace(/^\+91/, "").replace(/^91(?=[6-9]\d{9}$)/, "");
};

export const isValidMobile = (v: string): boolean => /^[6-9]\d{9}$/.test(v);
export const isValidPincode = (v: string): boolean => /^[1-9]\d{5}$/.test(v);
export const isValidEmail = (v: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254;

/** One-line delivery address from the structured parts. */
export function composeAddress(p: {
  house: string; street: string; landmark?: string; city: string; state: string;
}): string {
  return [p.house, p.street, p.landmark ? `Near ${p.landmark}` : "", p.city, p.state]
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

export interface CheckoutValidation {
  ok: boolean;
  errors: CheckoutErrors;
  firstError: string | null;
  value: CheckoutCustomer | null;
}

export function validateCheckout(raw: unknown): CheckoutValidation {
  const c = (raw ?? {}) as Record<string, unknown>;
  const errors: CheckoutErrors = {};

  const legacy =
    typeof c.buyerName !== "string" && typeof c.house !== "string" &&
    (typeof c.name === "string" || typeof c.address === "string");

  const buyerName = clean(legacy ? c.name : c.buyerName, 80);
  const buyerPhone = normalisePhone(legacy ? c.phone : c.buyerPhone);
  const email = clean(c.email, 254).toLowerCase();
  const isGift = !legacy && c.isGift === true;
  const recipientName = isGift ? clean(c.recipientName, 80) : "";
  const recipientPhone = isGift ? normalisePhone(c.recipientPhone) : "";
  const house = legacy ? "" : clean(c.house, 120);
  const street = legacy ? "" : clean(c.street, 160);
  const landmark = legacy ? "" : clean(c.landmark, 120);
  const city = legacy ? "" : clean(c.city, 80);
  const state = legacy ? "" : clean(c.state, 80);
  const legacyAddress = legacy ? clean(c.address, 300) : "";
  const pincode = clean(c.pincode, 6);
  const giftNote = clean(c.giftNote, 200);

  if (buyerName.length < 2) errors.buyerName = "Please enter your full name.";
  if (!isValidMobile(buyerPhone)) errors.buyerPhone = "Please enter a valid 10-digit mobile number.";
  if (email && !isValidEmail(email)) errors.email = "Please enter a valid email address, or leave it blank.";
  if (isGift) {
    if (recipientName.length < 2) errors.recipientName = "Please enter the recipient's full name.";
    if (!isValidMobile(recipientPhone)) errors.recipientPhone = "Please enter the recipient's valid 10-digit mobile number.";
  }
  if (!legacy) {
    if (house.length < 1) errors.house = "Please enter the house or flat number and building name.";
    if (street.length < 3) errors.street = "Please enter the street, area or colony.";
    if (city.length < 2) errors.city = "Please enter the city.";
    if (state.length < 2) errors.state = "Please enter the state.";
  } else if (legacyAddress.length < 10) {
    errors.street = "Please enter the full delivery address.";
  }
  if (!isValidPincode(pincode)) errors.pincode = "Please enter a valid 6-digit PIN code.";

  const firstKey = (Object.keys(errors) as CheckoutField[])[0];
  if (firstKey) {
    return { ok: false, errors, firstError: errors[firstKey] ?? null, value: null };
  }

  const address = legacy
    ? legacyAddress
    : composeAddress({ house, street, landmark, city, state });

  const value: CheckoutCustomer = {
    name: isGift ? recipientName : buyerName,
    phone: isGift ? recipientPhone : buyerPhone,
    address,
    pincode,
    buyerName,
    buyerPhone,
    ...(email ? { email } : {}),
    isGift,
    ...(isGift ? { recipientName, recipientPhone } : {}),
    house,
    street,
    ...(landmark ? { landmark } : {}),
    city,
    state,
    ...(giftNote ? { giftNote } : {}),
    marketingConsent: c.marketingConsent === true,
    giftWrap: c.giftWrap === true,
  };
  return { ok: true, errors: {}, firstError: null, value };
}

/** Saved-on-device address (localStorage). Only the fields the customer
 *  typed; never payment data. Versioned so a shape change can drop it. */
export interface SavedCheckout {
  v: 1;
  buyerName: string;
  buyerPhone: string;
  email: string;
  house: string;
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}
export const SAVED_ADDRESS_KEY = "lc-saved-address";

export function parseSavedCheckout(raw: string | null): SavedCheckout | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    if (j.v !== 1) return null;
    const s: SavedCheckout = {
      v: 1,
      buyerName: clean(j.buyerName, 80),
      buyerPhone: normalisePhone(j.buyerPhone),
      email: clean(j.email, 254),
      house: clean(j.house, 120),
      street: clean(j.street, 160),
      landmark: clean(j.landmark, 120),
      city: clean(j.city, 80),
      state: clean(j.state, 80),
      pincode: clean(j.pincode, 6),
    };
    return s.buyerName || s.house ? s : null;
  } catch {
    return null;
  }
}
