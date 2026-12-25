// Round-3 unit tests (25 Dec 2026). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addWorkingDays, deliveryEstimate, financialYearLabel, giftWrapFee,
  gstBreakup, gstHeads, invoiceNumber, isOrderableQty, launchChecks,
  ratingSummary, resolveDeliveryWindows, sanitizeFunnelProps,
  searchMatches, shiprocketStatus, stockLabel, validateReview,
} from "../lib/round3-core.ts";
import { computeTotals } from "../lib/payments/pricing-core.ts";

test("GST breakup reconciles to the inclusive amount", () => {
  for (const amt of [350, 450, 100, 15, 999.99]) {
    const { taxable, tax } = gstBreakup(amt);
    assert.equal(Math.round((taxable + tax) * 100) / 100, amt);
  }
  assert.deepEqual(gstBreakup(105), { taxable: 100, tax: 5 });
  assert.deepEqual(gstBreakup(0), { taxable: 0, tax: 0 });
});

test("GST heads: Delhi PIN splits CGST/SGST, others IGST", () => {
  assert.deepEqual(gstHeads("110008", 10), { cgst: 5, sgst: 5, igst: 0 });
  assert.deepEqual(gstHeads("400001", 10), { cgst: 0, sgst: 0, igst: 10 });
  const odd = gstHeads("110001", 5.01);
  assert.equal(Math.round((odd.cgst + odd.sgst) * 100) / 100, 5.01);
});

test("invoice numbers use the Indian financial year", () => {
  assert.equal(financialYearLabel(new Date("2026-12-25T10:00:00+05:30")), "2026-27");
  assert.equal(financialYearLabel(new Date("2027-02-01T10:00:00+05:30")), "2026-27");
  assert.equal(financialYearLabel(new Date("2027-04-01T10:00:00+05:30")), "2027-28");
  assert.equal(invoiceNumber(new Date("2026-12-25T10:00:00+05:30"), 7), "LC/2026-27/0007");
});

test("delivery windows default to dispatch 2-3 + transit 3-7", () => {
  const w = resolveDeliveryWindows(new Map());
  assert.deepEqual(w, { dispatchMin: 2, dispatchMax: 3, transitMin: 3, transitMax: 7 });
  const est = deliveryEstimate(w, new Date(2026, 11, 25)); // Fri 25 Dec 2026
  assert.equal(est.minDays, 5);
  assert.equal(est.maxDays, 10);
  assert.equal(est.label, "5–10 working days");
  // Sunday 27 Dec is skipped: +5 working days from Fri 25 = Thu 31 Dec
  assert.equal(est.earliest.getDate(), 31);
  assert.equal(addWorkingDays(new Date(2026, 11, 26), 1).getDay(), 1); // Sat -> Mon
  const swapped = resolveDeliveryWindows(new Map([["dispatch_min_days", 5], ["dispatch_max_days", 2]]));
  assert.equal(swapped.dispatchMin, 2);
  assert.equal(swapped.dispatchMax, 5);
});

test("gift wrap charges only when priced and selected", () => {
  assert.equal(giftWrapFee(0, true), 0);
  assert.equal(giftWrapFee(50, false), 0);
  assert.equal(giftWrapFee(50, true), 50);
  const t = computeTotals(350, 0, { flatFee: 100, freeAbove: 0, configured: true }, 50);
  assert.equal(t.total, 500);
  assert.equal(t.amountPaise, 50000);
});

test("stock labels are honest about tracked counts", () => {
  assert.equal(stockLabel("in", null), "In stock");
  assert.equal(stockLabel("in", 20), "In stock");
  assert.equal(stockLabel("in", 3), "Only 3 left");
  assert.equal(stockLabel("in", 0), "Out of stock");
  assert.equal(stockLabel("out", 9), "Out of stock");
  assert.equal(isOrderableQty(null, 20), true);
  assert.equal(isOrderableQty(2, 3), false);
  assert.equal(isOrderableQty(2, 2), true);
});

test("review validation", () => {
  assert.ok("error" in validateReview({ rating: 6, body: "lovely candle indeed", name: "Asha" }));
  assert.ok("error" in validateReview({ rating: 5, body: "short", name: "Asha" }));
  assert.ok("error" in validateReview({ rating: 5, body: "lovely candle indeed", name: "" }));
  assert.deepEqual(
    validateReview({ rating: 4, body: "  Lovely   glow and packaging  ", name: " Asha " }),
    { rating: 4, body: "Lovely glow and packaging", name: "Asha" }
  );
  assert.deepEqual(ratingSummary([]), { count: 0, average: 0 });
  assert.deepEqual(ratingSummary([5, 4, 4]), { count: 3, average: 4.3 });
});

test("search synonyms", () => {
  assert.equal(searchMatches("jar", "mini jar small glass jar gift gifting"), true);
  assert.equal(searchMatches("rose", "mini rose romantic gift gifting"), true);
  assert.equal(searchMatches("birthday", "daisy floral gift gifting"), true);
  assert.equal(searchMatches("gift", "peony floral gift gifting"), true);
  assert.equal(searchMatches("birthday", "snow flake fresh clean gift gifting"), false);
  assert.equal(searchMatches("", "anything"), true);
});

test("funnel props never carry PII or coupon codes", () => {
  const clean = sanitizeFunnelProps({
    product_id: "LC-009", value: 450, coupon: "LOVE123", phone: "9876543210",
    email: "a@b.com", name: "Asha", order_number: "LC-ABCD1234",
  });
  assert.deepEqual(clean, { product_id: "LC-009", value: 450 });
});

test("shiprocket stays off until every setting exists", () => {
  assert.equal(shiprocketStatus({}).configured, false);
  assert.ok(shiprocketStatus({}).missing.includes("SHIPROCKET_EMAIL"));
  const full = {
    email: "a@b.com", password: "x", pickupLocation: "Home",
    defaultWeightKg: "0.5", defaultLengthCm: "10", defaultBreadthCm: "10", defaultHeightCm: "10",
  };
  assert.equal(shiprocketStatus(full).configured, true);
  assert.equal(shiprocketStatus({ ...full, defaultWeightKg: "0" }).configured, false);
});

test("launch checks report live counts", () => {
  const checks = launchChecks({
    deliveryConfigured: true, deliveryFlatFee: 100, minimumOrder: 0,
    fragranceFilled: 2, productCount: 9, photosFilled: 1,
    legalFilled: 0, legalTotal: 7, notifyConfigured: false,
    shiprocketConfigured: false, reviewsPending: 3, giftWrapFee: 0, stockTracked: 0,
  });
  const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
  assert.equal(byId.delivery.ok, true);
  assert.match(byId.fragrance.detail, /2\/9/);
  assert.match(byId.photos.detail, /1\/9/);
  assert.equal(byId.reviews.ok, false);
  assert.match(byId.reviews.detail, /3 pending/);
});
