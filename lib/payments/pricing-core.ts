// Pure money maths for online checkout — no database, no catalogue, so it
// can be unit-tested directly. lib/payments/pricing.ts feeds it the
// server-priced subtotal, coupon discount and admin settings.

export interface DeliverySettingsLike {
  flatFee: number;
  freeAbove: number;
  configured?: boolean;
}

export interface Totals {
  goodsTotal: number;
  delivery: number;
  deliveryConfigured: boolean;
  total: number;
  amountPaise: number;
}

export function computeTotals(
  subtotal: number,
  discount: number,
  settings: DeliverySettingsLike,
  extraFee = 0 // e.g. gift wrap, already resolved server-side
): Totals {
  const goodsTotal = subtotal - discount;
  const deliveryConfigured =
    Boolean(settings.configured) || settings.flatFee > 0 || settings.freeAbove > 0;
  const delivery =
    deliveryConfigured &&
    !(settings.freeAbove > 0 && goodsTotal >= settings.freeAbove)
      ? settings.flatFee
      : 0;
  const total = Math.round((goodsTotal + delivery + Math.max(0, extraFee)) * 100) / 100;
  return {
    goodsTotal,
    delivery,
    deliveryConfigured,
    total,
    amountPaise: Math.round(total * 100),
  };
}

/** Rupees still needed to reach the minimum online order (0 = met, or no
 *  minimum configured). The minimum applies to the goods total after any
 *  coupon discount, before delivery. */
export function minimumOrderShortfall(
  goodsTotal: number,
  minimumOrder: number
): number {
  if (!Number.isFinite(minimumOrder) || minimumOrder <= 0) return 0;
  return Math.max(0, Math.round((minimumOrder - goodsTotal) * 100) / 100);
}

export function minimumOrderMessage(
  goodsTotal: number,
  minimumOrder: number
): string | null {
  const short = minimumOrderShortfall(goodsTotal, minimumOrder);
  if (short <= 0) return null;
  return `Online orders need a minimum of ₹${minimumOrder}. Your bag total is ₹${goodsTotal} — add ₹${short} more to pay online, or order on WhatsApp.`;
}
