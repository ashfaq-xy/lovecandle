import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { displayName, inStock } from "@/lib/products";
import { getProducts } from "@/lib/products-server";
import { verifyCoupon } from "@/lib/loyalty/service";
import {
  createWhatsAppOrderRecord, orderNumberOf, OrderError, validateCustomer,
} from "@/lib/orders";
import { lookupPinCode } from "@/lib/pincode";
import { getStoreSettings } from "@/lib/orders";
import { giftWrapFee as resolveGiftWrapFee, isOrderableQty } from "@/lib/round3-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { items, coupon?, customer } — saves a complete WhatsApp order
// (name, phone, address, PIN, gift note, coupon) and returns the order
// number + totals for the prefilled WhatsApp message. Prices are always
// recomputed on the server; the coupon discount is shown but the coupon
// is redeemed by the owner after confirmation, never here.
export async function POST(req: Request) {
  if (await dbRateLimited(`wa-order:${clientIp(req)}`, 30)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: { items?: unknown; coupon?: unknown; customer?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    const customer = validateCustomer(body.customer);
    if ((await lookupPinCode(customer.pincode)).status === "invalid") {
      throw new OrderError("Please enter a valid PIN code.");
    }
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      throw new OrderError("Your bag is empty. Please add a candle first.");
    }
    const catalogue = await getProducts();
    const lines = [];
    const seen = new Set<string>();
    for (const raw of body.items) {
      const id = (raw as { id?: unknown })?.id;
      const q = (raw as { q?: unknown })?.q;
      if (typeof id !== "string" || typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > 20 || seen.has(id)) {
        throw new OrderError("Something in your bag looks wrong. Please refresh the page and try again.");
      }
      seen.add(id);
      const p = catalogue.find((x) => x.id === id);
      if (!p) throw new OrderError("One item in your bag is no longer available. Please refresh the page and try again.");
      if (!inStock(p)) throw new OrderError(`${displayName(p)} is currently out of stock. Please remove it and try again.`);
      if (!isOrderableQty(p.stockQty, q)) throw new OrderError(`Only ${p.stockQty} × ${displayName(p)} left in stock. Please reduce the quantity and try again.`);
      lines.push({
        id: p.id, name: displayName(p), qty: q,
        unitPrice: p.price, lineTotal: p.price == null ? 0 : p.price * q,
      });
    }
    const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);
    let discount = 0;
    let coupon: string | null = null;
    const couponCode = typeof body.coupon === "string" ? body.coupon.trim().toUpperCase() : "";
    if (couponCode) {
      const r = await verifyCoupon(couponCode);
      if (r.status !== "valid") {
        throw new OrderError("This coupon code is not valid. Please check the code and try again.");
      }
      if (subtotal < r.coupon.minOrder) {
        throw new OrderError(
          `This coupon needs a minimum order of ₹${r.coupon.minOrder}. Your bag total is ₹${subtotal} — add ₹${r.coupon.minOrder - subtotal} more to use it.`
        );
      }
      discount = Math.min(r.coupon.value, subtotal);
      coupon = r.coupon.code;
    }
    const store = await getStoreSettings();
    const giftWrapFee = resolveGiftWrapFee(store.giftWrapFee, customer.giftWrap === true);
    const rec = await createWhatsAppOrderRecord({ lines, subtotal, discount, coupon, giftWrapFee }, customer);
    return json({
      ok: true,
      orderId: rec.id,
      orderNumber: orderNumberOf(rec.id),
      lines: rec.lines,
      subtotal: rec.subtotal,
      discount: rec.discount,
      coupon: rec.coupon,
      total: rec.total,
      customer: rec.customer,
      giftNote: rec.giftNote,
      giftWrapFee: rec.giftWrapFee,
    });
  } catch (e) {
    if (e instanceof OrderError) return bad(e.message, e.status);
    logError("[orders] whatsapp order failed", e);
    return json({ ok: false, message: "We could not save your order. Please message us on WhatsApp and we will take it there." }, 502);
  }
}
