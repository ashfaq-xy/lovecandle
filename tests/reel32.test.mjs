// Reel-32 points unit tests: pagination, log redaction, timeouts,
// debounce, skeletons, image dimensions. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pageSlice, redactForLog, structuredLogLine, ADMIN_PAGE_SIZE } from "../lib/reel32-core.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("pagination: 25 per page, clamped, empty-safe", () => {
  const items = Array.from({ length: 60 }, (_, i) => i + 1);
  assert.equal(ADMIN_PAGE_SIZE, 25);
  const p1 = pageSlice(items, 1);
  assert.deepEqual([p1.start, p1.end, p1.pageCount, p1.items.length], [1, 25, 3, 25]);
  const p3 = pageSlice(items, 3);
  assert.deepEqual([p3.start, p3.end, p3.items.length], [51, 60, 10]);
  // page beyond range clamps to last page (search shrank the list)
  assert.equal(pageSlice(items, 99).page, 3);
  assert.equal(pageSlice(items, 0).page, 1);
  const empty = pageSlice([], 5);
  assert.deepEqual([empty.page, empty.pageCount, empty.start, empty.end], [1, 1, 0, 0]);
});

test("log redaction: email and phone never survive", () => {
  const out = redactForLog("failed for asha@example.com phone +91 88260 69662 order 1234567890");
  assert.ok(!out.includes("asha@example.com"));
  assert.ok(!out.includes("88260"));
  assert.ok(!out.includes("1234567890"));
  assert.ok(out.includes("[email]") && out.includes("[number]"));
});

test("structured log line: JSON, error name only, fields redacted", () => {
  const line = structuredLogLine("error", "[orders] lookup failed",
    new Error("db down for user test@example.com"), { status: 500, note: "call 9876543210" },
    new Date("2026-12-26T00:00:00Z"));
  const j = JSON.parse(line);
  assert.equal(j.level, "error");
  assert.equal(j.event, "[orders] lookup failed");
  assert.equal(j.error, "Error");
  assert.ok(!j.message.includes("test@example.com"));
  assert.equal(j.status, 500);
  assert.ok(!j.note.includes("9876543210"));
});

test("admin lists paginate and searches debounce", () => {
  const orders = read("app/admin/OrdersSection.tsx");
  assert.ok(orders.includes("pageSlice(visible, page, ADMIN_PAGE_SIZE)"));
  assert.ok(orders.includes("useDebouncedValue(search, 250)"));
  assert.ok(orders.includes("<Pagination"));
  const customers = read("app/admin/CustomersSection.tsx");
  assert.ok(customers.includes("pageSlice(customers ?? [], page, ADMIN_PAGE_SIZE)"));
  assert.ok(customers.includes("<Pagination"));
  assert.ok(read("app/admin/PricesSection.tsx").includes("useDebouncedValue(search, 250)"));
  // shop search already defers keystrokes
  assert.ok(read("components/ShopClient.tsx").includes("useDeferredValue(q)"));
  // orders API serves enough rows for search + pagination
  assert.ok(read("app/api/admin/orders/route.ts").includes("listOrders(500)"));
});

test("every external/server fetch has a timeout", () => {
  for (const f of ["lib/shiprocket.ts", "app/api/admin/seo/route.ts", "lib/payments/razorpay.ts",
    "lib/pincode.ts", "lib/order-notify.ts", "components/CheckoutForm.tsx", "app/admin/shared.tsx"]) {
    assert.ok(read(f).includes("AbortSignal.timeout"), f);
  }
  const ship = read("lib/shiprocket.ts");
  assert.equal(ship.match(/AbortSignal\.timeout/g).length, 2);
});

test("structured logging: no raw console in server code", () => {
  for (const f of ["lib/orders.ts", "lib/shiprocket.ts", "app/api/payments/verify/route.ts",
    "app/api/admin/orders/route.ts", "lib/loyalty/two-factor.ts"]) {
    const s = read(f);
    assert.ok(!s.includes("console.error(") && !s.includes("console.warn("), f);
    assert.ok(s.includes('from "@/lib/log"'), f);
  }
  // order ids no longer logged
  assert.ok(!read("app/api/payments/verify/route.ts").includes("unknown order\", orderId"));
});

test("skeleton loaders on admin lists and checkout", () => {
  assert.ok(read("app/admin/shared.tsx").includes("export function TableSkeleton"));
  for (const f of ["OrdersSection", "CustomersSection", "PricesSection", "OverviewSection"]) {
    assert.ok(read(`app/admin/${f}.tsx`).includes("<TableSkeleton"), f);
  }
  assert.ok(read("app/checkout/CheckoutClient.tsx").includes("checkout-skeleton"));
  assert.ok(read("styles/admin.css").includes("prefers-reduced-motion"));
});

test("remote images reserve space (layout shift)", () => {
  assert.ok(read("components/ProductArt.tsx").includes("width={800} height={1000}"));
  const gal = read("components/ProductGallery.tsx");
  assert.ok(gal.includes("width={800} height={1000}"));
  assert.ok(gal.includes("width={160} height={160}"));
});
