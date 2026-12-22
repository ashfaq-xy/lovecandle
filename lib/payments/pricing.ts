import "server-only";
import { displayName, inStock } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import { verifyCoupon } from "@/lib/loyalty/service";
import { getDeliverySettings } from "@/lib/orders";

// Server-side pricing for online payment. The amount is always computed here
// from the product data — amounts sent by the browser are never trusted.

export interface PricedLine { id: string; name: string; qty: number; unitPrice: number; lineTotal: number; }
export interface PricedOrder {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  delivery: number; // delivery charge included in the total (0 until set in admin)
  deliveryConfigured: boolean; // false until Ashfaq sets a delivery charge in admin
  total: number; // payable total = subtotal − discount + delivery
  amountPaise: number;
  coupon: string | null; // applied coupon code (canonical), or null
}

// No online payment fee is charged to the customer: the business bears
// Razorpay's platform fee (decision 22 Dec 2026 — a uniform 2% surcharge
// line is a rule risk on UPI/RuPay debit). The customer pays exactly
// items − coupon discount + delivery.

export class PricingError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

const MAX_QTY = 20; // mirrors the bag limit in lib/cart.tsx

export async function priceOrder(rawItems: unknown, rawCoupon?: unknown): Promise<PricedOrder> {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    throw new PricingError("Your bag is empty. Please add a candle first.");
  }
  const catalogue = await getProducts(); // includes admin price overrides
  const lines: PricedLine[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    const id = (raw as { id?: unknown })?.id;
    const q = (raw as { q?: unknown })?.q;
    if (typeof id !== "string" || typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > MAX_QTY || seen.has(id)) {
      throw new PricingError("Something in your bag looks wrong. Please refresh the page and try again.");
    }
    seen.add(id);
    const p = catalogue.find((x) => x.id === id);
    if (!p) throw new PricingError("One item in your bag is no longer available. Please refresh the page and try again.");
    if (!inStock(p)) throw new PricingError(`${displayName(p)} is currently out of stock. Please remove it and try again.`);
    if (p.price == null) throw new PricingError(`${displayName(p)} does not have an online price yet. Please order it on WhatsApp so we can confirm the price with you.`);
    lines.push({ id: p.id, name: displayName(p), qty: q, unitPrice: p.price, lineTotal: p.price * q });
  }
  const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);

  let discount = 0;
  let coupon: string | null = null;
  const couponCode = typeof rawCoupon === "string" ? rawCoupon.trim().toUpperCase() : "";
  if (couponCode) {
    const r = await verifyCoupon(couponCode);
    // One generic message for every invalid state, so the quote endpoint
    // cannot be used to probe whether a guessed code exists or was used.
    if (r.status !== "valid") throw new PricingError("This coupon code is not valid. Please check the code and try again.");
    if (subtotal < r.coupon.minOrder) {
      throw new PricingError(`This coupon needs a minimum order of ₹${r.coupon.minOrder}. Your bag total is ₹${subtotal} — add ₹${r.coupon.minOrder - subtotal} more to use it.`);
    }
    discount = Math.min(r.coupon.value, subtotal);
    coupon = r.coupon.code;
  }

  const goodsTotal = subtotal - discount;
  if (goodsTotal < 1) throw new PricingError("The payable amount is too small for online payment. Please order on WhatsApp.");
  const settings = await getDeliverySettings();
  const deliveryConfigured = settings.flatFee > 0 || settings.freeAbove > 0;
  const delivery = deliveryConfigured && !(settings.freeAbove > 0 && goodsTotal >= settings.freeAbove)
    ? settings.flatFee
    : 0;
  const total = Math.round((goodsTotal + delivery) * 100) / 100;
  return { lines, subtotal, discount, delivery, deliveryConfigured, total, amountPaise: Math.round(total * 100), coupon };
}
