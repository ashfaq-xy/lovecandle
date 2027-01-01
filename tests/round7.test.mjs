// Round-7 (owner data + admin session fix) unit tests. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveStoreSettings } from "../lib/round2-core.ts";
import { DEFAULT_DELIVERY_WINDOWS } from "../lib/round3-core.ts";
import { computeTotals, minimumOrderShortfall } from "../lib/payments/pricing-core.ts";

test("owner defaults: minimum 299, delivery 100, free above 999", () => {
  const def = resolveStoreSettings(new Map());
  assert.deepEqual(def.delivery, { flatFee: 100, freeAbove: 1000, configured: true });
  assert.equal(def.minimumOrder, 299);
  // stale zero rows from before the decision do not override defaults
  const stale = resolveStoreSettings(new Map([
    ["delivery_flat_fee", 100], ["delivery_free_above", 0], ["minimum_order", 0],
  ]));
  assert.equal(stale.delivery.freeAbove, 1000);
  assert.equal(stale.minimumOrder, 299);
});

test("owner-saved settings win exactly after admin save marker", () => {
  const saved = resolveStoreSettings(new Map([
    ["store_defaults_v2", 1], ["delivery_flat_fee", 60],
    ["delivery_free_above", 0], ["minimum_order", 0],
  ]));
  assert.deepEqual(saved.delivery, { flatFee: 60, freeAbove: 0, configured: true });
  assert.equal(saved.minimumOrder, 0);
});

test("boundary: 999 pays delivery, 1000 is free; 250 blocked by minimum", () => {
  const d = { flatFee: 100, freeAbove: 1000, configured: true };
  assert.equal(computeTotals(350, 0, d).total, 450);
  assert.equal(computeTotals(999, 0, d).delivery, 100);
  assert.equal(computeTotals(1000, 0, d).delivery, 0);
  assert.equal(minimumOrderShortfall(250, 299), 49);
  assert.equal(minimumOrderShortfall(299, 299), 0);
});

test("dispatch window default is 1-2 days, transit 3-7", () => {
  assert.deepEqual(DEFAULT_DELIVERY_WINDOWS, {
    dispatchMin: 1, dispatchMax: 2, transitMin: 3, transitMax: 7,
  });
});

test("catalogue carries owner fragrance, wax, burn and stock facts", () => {
  const products = JSON.parse(readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));
  assert.equal(products.length, 10);
  for (const p of products) {
    assert.ok(p.fragranceNotes, p.id);
    assert.equal(p.scentStrength, "Medium", p.id);
    assert.equal(p.stockQty, 25, p.id);
    assert.doesNotMatch(JSON.stringify(p), /Vintage Wood|Fresh Wood|Pink Ocean|paraffin/i, p.id);
  }
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  assert.match(byId["LC-005"].fragranceNotes, /rose/i);
  // 1 Jan 2027: owner removed old product photos. Jar Candle carries the
  // owner's new 5 photos in his 1-5 order (1 = front, hover shows 5).
  assert.deepEqual(byId["LC-005"].images, []);
  assert.deepEqual(byId["LC-009"].images, [1, 2, 3, 4, 5].map((n) => `/products/jar-candle-${n}.jpg`));
  assert.equal(byId["LC-009"].name, "Red Heart Jar Candle");
  assert.equal(byId["LC-010"].name, "Pink Heart Jar Candle");
  assert.equal(byId["LC-010"].price, 350);
  assert.deepEqual(byId["LC-010"].images, [1, 2, 3, 4, 5].map((n) => `/products/pink-heart-jar-candle-${n}.jpg`));
  assert.deepEqual(byId["LC-008"].images, [1, 2, 3, 4].map((n) => `/products/mini-jar-${n}.jpg`));
  assert.match(byId["LC-008"].wax, /soy and gel/i);
  assert.match(byId["LC-009"].wax, /soy and gel/i);
  assert.match(byId["LC-002"].burn, /6–7/);
  assert.match(byId["LC-008"].burn, /24/);
});

test("admin pages await the session check (no truthy-Promise shell)", () => {
  const files = [
    "app/admin/layout.tsx", "app/admin/page.tsx",
    ...["analytics","bundles","cards","coupons","customers","launch","orders","products","reviews","seo","settings"]
      .map((s) => `app/admin/${s}/page.tsx`),
  ];
  for (const f of files) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.match(src, /await isAdmin\(\)/, f);
    assert.doesNotMatch(src, /if \(!isAdmin\(\)\)/, f);
  }
  const shared = readFileSync(new URL("../app/admin/shared.tsx", import.meta.url), "utf8");
  assert.match(shared, /session has expired/i);
});
