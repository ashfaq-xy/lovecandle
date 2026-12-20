import "server-only";
import { displayName, inStock } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import { verifyCoupon } from "@/lib/loyalty/service";

// Server-side pricing for online payment. The amount is always computed here
// from the product data — amounts sent by the browser are never trusted.

export interface PricedLine { id: string; name: string; qty: number; unitPrice: number; lineTotal: number; }
export interface PricedOrder {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  paymentFee: number; // online payment fee charged to the customer (see below)
  total: number; // payable total = subtotal − discount + paymentFee
  amountPaise: number;
  coupon: string | null; // applied coupon code (canonical), or null
}

// The customer bears Razorpay's 2% platform fee on online payments. The fee
// is grossed up (2/98 of the goods total) because Razorpay's percentage
// applies to the full amount charged, fee included. GST on Razorpay's fee
// is recovered by the business as input credit, so it is not passed on.
export const PAYMENT_FEE_RATE = 0.02;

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
    if (r.status === "not_found") throw new PricingError("This coupon code was not found. Please check the code (it starts with LOVE) and try again.");
    if (r.status === "redeemed") throw new PricingError("This coupon has already been used.");
    if (r.status === "expired") throw new PricingError("This coupon has expired.");
    if (subtotal < r.coupon.minOrder) {
      throw new PricingError(`This coupon needs a minimum order of ₹${r.coupon.minOrder}. Your bag total is ₹${subtotal} — add ₹${r.coupon.minOrder - subtotal} more to use it.`);
    }
    discount = Math.min(r.coupon.value, subtotal);
    coupon = r.coupon.code;
  }

  const goodsTotal = subtotal - discount;
  if (goodsTotal < 1) throw new PricingError("The payable amount is too small for online payment. Please order on WhatsApp.");
  const paymentFee = Math.round(goodsTotal * (PAYMENT_FEE_RATE / (1 - PAYMENT_FEE_RATE)) * 100) / 100;
  const total = Math.round((goodsTotal + paymentFee) * 100) / 100;
  return { lines, subtotal, discount, paymentFee, total, amountPaise: Math.round(total * 100), coupon };
}
