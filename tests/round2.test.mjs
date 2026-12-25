// Round-2 unit tests (25 Dec 2026). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyticsAllowed, consentRecord, crossSell, inPriceBand, matchesOccasion,
  originAllowed, parseAdminTokenPayload, parseConsent, parseLookupPhone,
  parseOrderNumber, progressHints, resolveStoreSettings,
  sessionVersionAccepted, validOccasion, validPriceBand,
} from "../lib/round2-core.ts";

test("consent: analytics only after explicit grant", () => {
  assert.equal(parseConsent(null), null);
  assert.equal(parseConsent(""), null);
  assert.equal(parseConsent("junk"), null);
  assert.equal(parseConsent(consentRecord("granted")), "granted");
  assert.equal(parseConsent(consentRecord("denied")), "denied");
  assert.equal(analyticsAllowed(null), false);
  assert.equal(analyticsAllowed("denied"), false);
  assert.equal(analyticsAllowed("granted"), true);
});

test("price bands: under 100 / 100-200 / 200+", () => {
  assert.equal(inPriceBand(15, "under100"), true);
  assert.equal(inPriceBand(100, "under100"), false);
  assert.equal(inPriceBand(100, "100-200"), true);
  assert.equal(inPriceBand(200, "100-200"), true);
  assert.equal(inPriceBand(350, "200plus"), true);
  assert.equal(inPriceBand(200, "200plus"), false);
  assert.equal(inPriceBand(null, "under100"), false);
  assert.equal(inPriceBand(null, "all"), true);
  assert.equal(validPriceBand("100-200"), "100-200");
  assert.equal(validPriceBand("bogus"), "all");
});

test("occasion picks use existing categories, festive uses product text", () => {
  assert.equal(matchesOccasion({ name: "Mini Rose", category: "Romantic" }, "Anniversary"), true);
  assert.equal(matchesOccasion({ name: "Mini Rose", category: "Romantic" }, "Housewarming"), false);
  assert.equal(matchesOccasion({ name: "Christmas Tree", category: "Floral", short: "festive candle" }, "Festive"), true);
  assert.equal(matchesOccasion({ name: "Peony", category: "Floral" }, ""), true);
  assert.equal(validOccasion("Birthday"), "Birthday");
  assert.equal(validOccasion("Diwali"), "");
});

test("bag progress hints: coupon, free delivery, minimum", () => {
  const hints = progressHints({
    subtotal: 350, couponMinOrder: 499, couponValue: 100, couponApplied: false,
    freeAbove: 999, minimumOrder: 0,
  });
  assert.equal(hints.length, 2);
  assert.match(hints[0].text, /Add ₹149 more to use a ₹100 off/);
  assert.match(hints[1].text, /Add ₹649 more for free delivery/);
  // Nothing configured / already reached -> no hints.
  assert.deepEqual(progressHints({
    subtotal: 600, couponMinOrder: 499, couponValue: 100, couponApplied: true,
    freeAbove: 0, minimumOrder: 0,
  }), []);
  const min = progressHints({
    subtotal: 15, couponMinOrder: 499, couponValue: 100, couponApplied: true,
    freeAbove: 0, minimumOrder: 299,
  });
  assert.match(min[0].text, /Add ₹284 more to reach the ₹299 minimum/);
  assert.deepEqual(progressHints({
    subtotal: 0, couponMinOrder: 499, couponValue: 100, couponApplied: false,
    freeAbove: 999, minimumOrder: 299,
  }), []);
});

test("order lookup validation", () => {
  assert.equal(parseOrderNumber("LC-1A2B3C4D"), "1A2B3C4D");
  assert.equal(parseOrderNumber(" lc-1a2b3c4d "), "1A2B3C4D");
  assert.equal(parseOrderNumber("LC-123"), null);
  assert.equal(parseOrderNumber("1A2B3C4D"), null);
  assert.equal(parseOrderNumber(42), null);
  assert.equal(parseLookupPhone("9876543210"), "9876543210");
  assert.equal(parseLookupPhone("+91 98765 43210"), "9876543210");
  assert.equal(parseLookupPhone("1234567890"), null);
  assert.equal(parseLookupPhone("98765"), null);
});

test("cross-sell: in-stock, excludes bag, price-aware, no bundle price", () => {
  const list = [
    { id: "A", price: 350, stock: "in", category: "Woody & Warm" },
    { id: "B", price: 15, stock: "in", category: "Romantic" },
    { id: "C", price: 150, stock: "in", category: "Floral" },
    { id: "D", price: 50, stock: "out", category: "Floral" },
    { id: "E", price: 100, stock: "in", category: "Floral" },
  ];
  const picks = crossSell(list, { excludeIds: ["A"], anchorPrice: 350, anchorCategory: "Woody & Warm", n: 2 });
  assert.deepEqual(picks.map((p) => p.id), ["C", "E"]);
});

test("admin session versioning", () => {
  assert.deepEqual(parseAdminTokenPayload("123456"), { exp: 123456, version: 0 });
  assert.deepEqual(parseAdminTokenPayload("123456.3"), { exp: 123456, version: 3 });
  assert.equal(parseAdminTokenPayload("abc"), null);
  assert.equal(sessionVersionAccepted(0, 1), true); // legacy at initial version
  assert.equal(sessionVersionAccepted(0, 2), false); // legacy after a bump
  assert.equal(sessionVersionAccepted(2, 2), true);
  assert.equal(sessionVersionAccepted(1, 2), false);
});

test("admin origin check", () => {
  assert.equal(originAllowed(null, "lovecandle.in"), true);
  assert.equal(originAllowed("https://lovecandle.in", "lovecandle.in"), true);
  assert.equal(originAllowed("https://evil.example", "lovecandle.in"), false);
  assert.equal(originAllowed("not a url", "lovecandle.in"), false);
});

test("delivery default: flat 100 until admin saves a value", () => {
  const def = resolveStoreSettings(new Map());
  assert.deepEqual(def.delivery, { flatFee: 100, freeAbove: 1000, configured: true });
  assert.equal(def.minimumOrder, 299);
  // Jar Candle maths with the default: 350 + 100 = 450.
  assert.equal(350 + def.delivery.flatFee, 450);
  // Any saved admin row wins, including explicit free delivery.
  const free = resolveStoreSettings(new Map([["delivery_configured", 1], ["delivery_flat_fee", 0]]));
  assert.deepEqual(free.delivery, { flatFee: 0, freeAbove: 0, configured: true });
  const saved = resolveStoreSettings(new Map([["delivery_flat_fee", 60], ["delivery_free_above", 999], ["minimum_order", 299]]));
  assert.deepEqual(saved.delivery, { flatFee: 60, freeAbove: 999, configured: true });
  assert.equal(saved.minimumOrder, 299);
});
