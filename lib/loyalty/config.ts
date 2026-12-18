// LOVE CANDLE parcel-QR loyalty — single place for all tunables.
// Change values here or via environment variables (env wins).
const num = (v: string | undefined, d: number) => {
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : d;
};

export const loyaltyConfig = {
  whatsappNumber: process.env.LOYALTY_WHATSAPP || "918826069662",
  couponValue: num(process.env.COUPON_VALUE, 100), // ₹ off
  couponMinOrder: num(process.env.COUPON_MIN_ORDER, 499), // ₹ minimum order
  couponExpiryDays: num(process.env.COUPON_EXPIRY_DAYS, 30),
  brandName: process.env.LOYALTY_BRAND || "LOVE CANDLE",
  cardHeadline: process.env.LOYALTY_CARD_TEXT || "Scan karo — agle order par ₹100 off",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "https://lovecandle.vercel.app").replace(/\/$/, ""),
};

export const waLink = (couponCode: string) =>
  `https://wa.me/${loyaltyConfig.whatsappNumber}?text=${encodeURIComponent(
    `Hi LOVE CANDLE! Mera coupon code hai ${couponCode} (₹${loyaltyConfig.couponValue} off, min order ₹${loyaltyConfig.couponMinOrder}). Mujhe order karna hai.`
  )}`;
