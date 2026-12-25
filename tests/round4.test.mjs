// Round-4 unit tests (25 Dec 2026). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MARGIN, breakEvenBasket, bundleSavings, bundleStock, canTransition,
  computeAnalytics, csvCell, emailTemplate, gstRegisterRows, isFollowUpOrder,
  marginFor, scrubSecrets, toCsv, validateBundle, validateWaitlist,
  whatsappLink, whatsappUpdateMessage,
} from "../lib/round4-core.ts";

test("fulfilment flow is forward-only with cancel/return exits", () => {
  assert.equal(canTransition("new", "packed"), true);
  assert.equal(canTransition("packed", "shipped"), true);
  assert.equal(canTransition("shipped", "delivered"), true);
  assert.equal(canTransition("delivered", "returned"), true);
  assert.equal(canTransition("new", "delivered"), false);
  assert.equal(canTransition("delivered", "packed"), false);
  assert.equal(canTransition("cancelled", "packed"), false);
  assert.equal(canTransition("packed", "packed"), true);
});

test("follow-up flags unpaid online and stale WhatsApp orders only", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  const base = { status: "created", source: "online", fulfilmentStatus: "new" };
  assert.equal(isFollowUpOrder({ ...base, createdAt: "2026-12-26T10:00:00Z" }, now), true);
  assert.equal(isFollowUpOrder({ ...base, createdAt: "2026-12-26T11:50:00Z" }, now), false);
  assert.equal(isFollowUpOrder({ ...base, status: "paid", createdAt: "2026-12-20T10:00:00Z" }, now), false);
  assert.equal(isFollowUpOrder({ ...base, source: "whatsapp", createdAt: "2026-12-24T10:00:00Z" }, now), true);
  assert.equal(isFollowUpOrder({ ...base, fulfilmentStatus: "cancelled", createdAt: "2026-12-20T10:00:00Z" }, now), false);
});

test("WhatsApp templates are professional and carry order facts", () => {
  const o = { orderNumber: "LC-ABCD1234", customerName: "Asha Verma", total: 450, awbCode: "AWB9", trackingUrl: "https://track.example/9" };
  const shipped = whatsappUpdateMessage("shipped", o);
  assert.match(shipped, /Hi Asha/);
  assert.match(shipped, /LC-ABCD1234/);
  assert.match(shipped, /AWB9/);
  assert.match(whatsappUpdateMessage("delivered", o), /48 hours/);
  assert.match(whatsappUpdateMessage("waitlist", { ...o, productName: "Jar Candle" }), /back in stock/);
  assert.equal(whatsappLink("9876543210", "hi there"), "https://wa.me/919876543210?text=hi%20there");
});

const order = (over) => ({
  status: "paid", source: "online", fulfilmentStatus: "new",
  customerPhone: "9876543210", total: 450, discount: 0, coupon: null,
  createdAt: "2026-12-25T10:00:00Z", paidAt: "2026-12-25T10:05:00Z",
  lines: [{ id: "LC-009", name: "Jar Candle", qty: 1, lineTotal: 350 }],
  ...over,
});

test("analytics counts real paid orders, repeats and coupons", () => {
  const a = computeAnalytics([
    order({}),
    order({ total: 350, coupon: "LOVE1", discount: 100 }),
    order({ customerPhone: "9811111111", status: "created", paidAt: null }),
  ], new Date("2026-12-26T12:00:00Z"));
  assert.equal(a.paidOrders, 2);
  assert.equal(a.revenue, 800);
  assert.equal(a.averageOrderValue, 400);
  assert.equal(a.repeatCustomers, 1);
  assert.equal(a.couponOrders, 1);
  assert.equal(a.couponDiscountTotal, 100);
  assert.equal(a.pendingPaymentCount, 1);
  assert.equal(a.salesByProduct[0].qty, 2);
  const empty = computeAnalytics([]);
  assert.equal(empty.revenue, 0);
  assert.equal(empty.averageOrderValue, 0);
});

test("GST register reconciles and splits Delhi CGST/SGST", () => {
  const rows = gstRegisterRows([
    { invoiceNo: "LC/2026-27/0001", orderNumber: "LC-1", paidAt: "2026-12-25T10:00:00Z",
      createdAt: "2026-12-25T10:00:00Z", customerName: "Asha", pincode: "110001",
      subtotal: 350, discount: 0, giftWrapFee: 0, delivery: 100, total: 450, status: "paid" },
    { invoiceNo: null, orderNumber: "LC-2", paidAt: null,
      createdAt: "2026-12-25T10:00:00Z", customerName: "Unpaid", pincode: "400001",
      subtotal: 150, discount: 0, giftWrapFee: 0, delivery: 100, total: 250, status: "created" },
  ], "2026-12");
  assert.equal(rows.length, 2); // header + one paid row
  const r = rows[1];
  assert.equal(r[10] + r[11], 450); // taxable + GST = total
  assert.equal(r[12] + r[13], r[11]); // CGST + SGST = GST
  assert.equal(r[14], 0);
});

test("CSV escapes quotes and neutralises formula injection", () => {
  assert.equal(csvCell('a"b'), '"a""b"');
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.match(toCsv([["a", "b"]]), /a,b\r\n/);
});

test("margin calculator: small candles lose, jar candle profits", () => {
  const jar = marginFor(350, DEFAULT_MARGIN);
  assert.ok(jar.profit > 100, `jar profit ${jar.profit}`);
  const mini = marginFor(15, { ...DEFAULT_MARGIN, deliveryCharged: 100 });
  assert.ok(mini.profit < 0, `mini profit ${mini.profit}`);
  const be = breakEvenBasket(DEFAULT_MARGIN);
  assert.ok(be > 150 && be < 600, `break-even ${be}`);
});

test("bundle validation, stock and savings", () => {
  const ids = new Set(["LC-001", "LC-002"]);
  assert.equal(validateBundle({ name: "Duo", price: 200, items: [{ id: "LC-001", qty: 1 }] }, ids).ok, false);
  assert.equal(validateBundle({ name: "Duo", price: 0, items: [{ id: "LC-001", qty: 1 }, { id: "LC-002", qty: 1 }] }, ids).ok, false);
  const good = validateBundle({ name: "Festive Duo", price: 200, items: [{ id: "LC-001", qty: 2 }, { id: "LC-002", qty: 1 }] }, ids);
  assert.equal(good.ok, true);
  assert.deepEqual(
    bundleStock([{ id: "LC-001", qty: 2 }, { id: "LC-002", qty: 1 }],
      [{ id: "LC-001", stock: "in", stockQty: 5 }, { id: "LC-002", stock: "in", stockQty: 3 }]),
    { stock: "in", stockQty: 2 });
  assert.equal(
    bundleStock([{ id: "LC-001", qty: 1 }], [{ id: "LC-001", stock: "out", stockQty: null }]).stock,
    "out");
  assert.equal(bundleSavings([{ id: "LC-001", qty: 2 }], () => 150, 250), 50);
});

test("waitlist validation needs phone and consent", () => {
  assert.equal(validateWaitlist({ productId: "LC-001", phone: "9876543210", consent: false }).ok, false);
  assert.equal(validateWaitlist({ productId: "LC-001", phone: "123", consent: true }).ok, false);
  const good = validateWaitlist({ productId: "LC-001", phone: "+91 98765 43210", consent: true });
  assert.deepEqual(good, { ok: true, productId: "LC-001", phone: "9876543210" });
});

test("email templates carry facts and escape HTML", () => {
  const t = emailTemplate("shipped", {
    orderNumber: "LC-1", customerName: "<b>Asha</b>", total: 450,
    trackingUrl: "https://track.example/9", awbCode: "AWB9",
    lines: [{ name: "Jar Candle", qty: 1, lineTotal: 350 }],
  });
  assert.match(t.subject, /shipped/);
  assert.match(t.html, /&lt;b&gt;/);
  assert.match(t.text, /AWB9/);
});

test("backup scrub removes secret-shaped keys at any depth", () => {
  const out = scrubSecrets({ a: 1, apiKey: "x", nested: [{ password: "y", keep: 2 }], code_hash: "z" });
  assert.deepEqual(out, { a: 1, nested: [{ keep: 2 }] });
});
