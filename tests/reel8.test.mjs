// Reel-8 store points: trust line, thank-you survey (after payment
// only), profit per visitor, pack presets, safe add-on suggestion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateSurvey, profitPerVisitor, surveyCounts } from "../lib/reel8-core.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("survey: only known labels stored, at least one answer", () => {
  assert.deepEqual(validateSurvey({ source: "Instagram", boughtFor: "A gift" }),
    { source: "Instagram", boughtFor: "A gift" });
  assert.deepEqual(validateSurvey({ source: "Instagram" }),
    { source: "Instagram", boughtFor: null });
  assert.equal(validateSurvey({ source: "<script>", boughtFor: "junk" }), null);
  assert.equal(validateSurvey({}), null);
  assert.equal(validateSurvey(null), null);
});

test("survey: thank-you page only, after payment, never checkout", () => {
  const ty = read("app/thank-you/ThankYouClient.tsx");
  assert.match(ty, /Two quick questions/);
  assert.match(ty, /paid\.orderNumber && paid\.phone/);
  const route = read("app/api/orders/survey/route.ts");
  assert.match(route, /order\.status !== "paid"/);
  const orders = read("lib/orders.ts");
  assert.match(orders, /WHERE id = \$1 AND status = 'paid'/);
  const checkout = read("components/CheckoutForm.tsx");
  assert.doesNotMatch(checkout, /survey/i);
});

test("profit per visitor: null until real visitors + paid orders", () => {
  assert.equal(profitPerVisitor({ visitors: 0, paidOrders: 5, revenue: 2000, estimatedProfit: 800 }), null);
  assert.equal(profitPerVisitor({ visitors: 500, paidOrders: 0, revenue: 0, estimatedProfit: 0 }), null);
  const ppv = profitPerVisitor({ visitors: 500, paidOrders: 10, revenue: 4500, estimatedProfit: 1800 });
  assert.deepEqual(ppv, {
    visitors: 500, revenuePerVisitor: 9,
    estimatedProfitPerVisitor: 3.6, conversionPct: 2,
  });
});

test("survey counts bucket answers for admin", () => {
  const c = surveyCounts([
    { source: "Instagram", boughtFor: "A gift" },
    { source: "Instagram", boughtFor: null },
    { source: null, boughtFor: null },
  ]);
  assert.equal(c.answered, 2);
  assert.deepEqual(c.bySource, [{ label: "Instagram", count: 2 }]);
  assert.deepEqual(c.byFor, [{ label: "A gift", count: 1 }]);
});

test("trust line sits under the buy button on every product page", () => {
  const page = read("app/shop/[id]/page.tsx");
  const atb = page.indexOf("<AddToBag");
  const trust = page.indexOf('className="pp-trust"');
  assert.ok(atb > -1 && trust > atb, "trust line after AddToBag");
  assert.match(page, /Secure online payment/);
  assert.match(page, /returnable within 24 hours of delivery/);
});

test("pack presets exist, no pack price invented in code", () => {
  const bundles = read("app/admin/BundlesSection.tsx");
  assert.match(bundles, /Pack of 2/);
  assert.match(bundles, /Pack of 3/);
  assert.match(bundles, /you still set the pack price yourself/);
});

test("post-payment add-on is a WhatsApp suggestion, no auto charge", () => {
  const ty = read("app/thank-you/ThankYouClient.tsx");
  assert.match(ty, /nothing is charged automatically/);
  assert.match(ty, /Add a candle on WhatsApp/);
});
