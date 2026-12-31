// Coupon single-spend regression tests (audit H1, 31 Dec 2026).
// markOrderPaid needs a live DB, so these pin the money-path invariants
// in source: atomic redeem before fulfilment, hold on redeem failure,
// and a Razorpay order expiry matching the coupon reservation window.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const orders = readFileSync(new URL("../lib/orders.ts", import.meta.url), "utf8");
const razorpay = readFileSync(new URL("../lib/payments/razorpay.ts", import.meta.url), "utf8");
const verify = readFileSync(new URL("../app/api/payments/verify/route.ts", import.meta.url), "utf8");
const webhook = readFileSync(new URL("../app/api/payments/webhook/route.ts", import.meta.url), "utf8");

test("coupon redeem is atomic, expiry-checked and mandatory", () => {
  assert.match(orders, /UPDATE coupons SET status='redeemed'[\s\S]*?WHERE code=\$1 AND status='active' AND expiry > now\(\)/);
  // Redeem happens before the invoice/stock fulfilment path.
  assert.ok(orders.indexOf("status='redeemed'") < orders.indexOf("nextval('invoice_serial_seq')"));
});

test("redeem failure holds the order for refund instead of fulfilling it", () => {
  assert.match(orders, /fulfilment_status='cancelled', refund_status='pending'/);
  assert.match(orders, /couponHold: true/);
  // Held orders never create a shipment from either payment path.
  assert.match(verify, /!marked\.alreadyPaid && !marked\.couponHold/);
  assert.match(webhook, /!marked\.alreadyPaid && !marked\.couponHold/);
});

test("razorpay orders expire with the coupon reservation window", () => {
  assert.match(razorpay, /expire_by: expireBy/);
  assert.match(razorpay, /RAZORPAY_ORDER_TTL_SECONDS = 30 \* 60/);
});
