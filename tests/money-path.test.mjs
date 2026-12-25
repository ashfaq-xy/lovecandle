// Money-path + privacy unit tests. Run: npm test
// Imports the pure TypeScript modules directly (Node type stripping).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTotals, minimumOrderShortfall, minimumOrderMessage } from "../lib/payments/pricing-core.ts";
import { sanitizeAnalyticsUrl, scrubAnalyticsProperties, isTrackablePath } from "../lib/analytics-url.ts";

test("delivery unset: not configured, goods-only total, online pay blocked upstream", () => {
  const t = computeTotals(350, 0, { flatFee: 0, freeAbove: 0, configured: false });
  assert.equal(t.deliveryConfigured, false);
  assert.equal(t.delivery, 0);
  assert.equal(t.total, 350);
});

test("explicit free delivery: configured with zero charge", () => {
  const t = computeTotals(350, 0, { flatFee: 0, freeAbove: 0, configured: true });
  assert.equal(t.deliveryConfigured, true);
  assert.equal(t.delivery, 0);
  assert.equal(t.total, 350);
});

test("flat fee added; free above threshold waives it", () => {
  assert.equal(computeTotals(200, 0, { flatFee: 60, freeAbove: 499 }).delivery, 60);
  assert.equal(computeTotals(200, 0, { flatFee: 60, freeAbove: 499 }).total, 260);
  const free = computeTotals(600, 100, { flatFee: 60, freeAbove: 499 });
  assert.equal(free.delivery, 0);
  assert.equal(free.deliveryConfigured, true);
  assert.equal(free.total, 500);
});

test("coupon discount and paise rounding", () => {
  const t = computeTotals(499, 100, { flatFee: 49.5, freeAbove: 0 });
  assert.equal(t.goodsTotal, 399);
  assert.equal(t.total, 448.5);
  assert.equal(t.amountPaise, 44850);
});

test("minimum order shortfall and message", () => {
  assert.equal(minimumOrderShortfall(15, 0), 0);
  assert.equal(minimumOrderShortfall(15, 299), 284);
  assert.equal(minimumOrderShortfall(300, 299), 0);
  assert.match(minimumOrderMessage(15, 299), /add ₹284 more/);
  assert.equal(minimumOrderMessage(300, 299), null);
});

test("analytics: reward and admin URLs are never sent", () => {
  assert.equal(sanitizeAnalyticsUrl("https://lovecandle.in/reward/LOVE1234567890"), null);
  assert.equal(sanitizeAnalyticsUrl("https://lovecandle.in/admin/orders"), null);
  assert.equal(isTrackablePath("/reward/ABC"), false);
  assert.equal(isTrackablePath("/shop"), true);
});

test("analytics: query strings (search terms) are stripped", () => {
  assert.equal(
    sanitizeAnalyticsUrl("https://lovecandle.in/shop?q=rose+gift&cat=Floral"),
    "https://lovecandle.in/shop"
  );
  const props = { $current_url: "https://lovecandle.in/shop?q=secret", $pathname: "/shop?q=secret" };
  assert.equal(scrubAnalyticsProperties(props), true);
  assert.equal(props.$current_url, "https://lovecandle.in/shop");
  assert.equal(props.$pathname, "/shop");
  assert.equal(scrubAnalyticsProperties({ $current_url: "https://lovecandle.in/reward/XYZ" }), false);
});
