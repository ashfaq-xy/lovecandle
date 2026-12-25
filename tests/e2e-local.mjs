// Local end-to-end checks against a dev server with the in-memory mock
// database (no DATABASE_URL, no real payment, no real order).
// Run: npm run build && npm run test:e2e   (production build, local mock DB)
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASSWORD = "e2e-local-admin-password-123";

const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
  env: {
    ...process.env,
    ADMIN_PASSWORD,
    ADMIN_SECRET: "e2e-local-admin-secret-0123456789abcdef",
    DATABASE_URL: "",
    LC_LOCAL_MEMORY_DB: "1",
    NEXT_PUBLIC_POSTHOG_KEY: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
  detached: true,
});
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitReady() {
  for (let i = 0; i < 90; i++) {
    try {
      // Any HTTP response means the server is up (health is 503
      // without a database, which is expected for the local mock).
      await fetch(`${BASE}/api/health`);
      return;
    } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`dev server did not start\n${serverLog.slice(-2000)}`);
}
async function post(path, body, headers = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: r.status, headers: r.headers, json: await r.json().catch(() => null), raw: r };
}

const customer = {
  name: "E2E Tester", phone: "9876543210",
  address: "1 Test Street, Patel Nagar, New Delhi", pincode: "110008",
};

try {
  await waitReady();
  let passed = 0;
  const ok = (name) => { passed++; console.log(`✔ ${name}`); };

  // 1. WhatsApp order saves server-side with totals + delivery default.
  const wa = await post("/api/orders/whatsapp", {
    items: [{ id: "LC-009", q: 2 }], customer,
  });
  assert.equal(wa.json.ok, true, JSON.stringify(wa.json));
  assert.equal(wa.json.subtotal, 700);
  assert.match(wa.json.orderNumber, /^LC-[0-9A-F]{8}$/);
  const orderNumber = wa.json.orderNumber;
  ok("WhatsApp order saved with order number");

  // 2. Quote shows flat ₹100 delivery by default.
  const quote = await post("/api/payments/quote", { items: [{ id: "LC-009", q: 1 }] });
  assert.equal(quote.json.delivery, 100);
  assert.equal(quote.json.total, 450);
  ok("quote includes flat ₹100 delivery");

  // 3. Coupon retry: an invalid coupon fails generically, then the same
  //    bag quotes cleanly without it (retry is never locked out).
  const badCoupon = await post("/api/payments/quote", {
    items: [{ id: "LC-009", q: 2 }], coupon: "LOVENOTREAL1",
  });
  assert.equal(badCoupon.json.ok, false);
  const retry = await post("/api/payments/quote", { items: [{ id: "LC-009", q: 2 }] });
  assert.equal(retry.json.ok, true);
  assert.equal(retry.json.total, 800);
  ok("coupon failure is generic and retry succeeds");

  // 4. Order-status lookup: right pair works, wrong phone is generic.
  const lookup = await post("/api/orders/lookup", { orderNumber, phone: customer.phone });
  assert.equal(lookup.json.ok, true);
  assert.equal(lookup.json.order.total, 700);
  const wrong = await post("/api/orders/lookup", { orderNumber, phone: "9000000001" });
  assert.equal(wrong.status, 404);
  ok("order-status lookup verifies order number + phone");

  // 5. Review: verified against the order, held for moderation.
  const review = await post("/api/reviews", {
    orderNumber, phone: customer.phone, productId: "LC-009",
    rating: 5, name: "E2E Tester", body: "Beautiful glow and careful packaging, very happy.",
  });
  assert.equal(review.json.ok, true, JSON.stringify(review.json));
  const dup = await post("/api/reviews", {
    orderNumber, phone: customer.phone, productId: "LC-009",
    rating: 4, name: "E2E Tester", body: "Trying to review the same candle twice here.",
  });
  assert.equal(dup.json.ok, false);
  const pageBefore = await (await fetch(`${BASE}/shop/LC-009`)).text();
  assert.ok(!pageBefore.includes("Beautiful glow and careful packaging"),
    "pending review must not be public");
  assert.ok(pageBefore.includes("No reviews yet"));
  ok("review held for moderation, duplicate blocked, empty state honest");

  // 6. Admin moderation approves it; then it is public with the rating.
  const login = await post("/api/admin/login", { password: ADMIN_PASSWORD });
  assert.equal(login.json.ok, true, JSON.stringify(login.json));
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  assert.ok(cookie.includes("lc_admin="));
  const list = await (await fetch(`${BASE}/api/admin/reviews`, { headers: { cookie } })).json();
  assert.equal(list.reviews.length, 1);
  assert.equal(list.reviews[0].status, "pending");
  const approve = await post("/api/admin/reviews",
    { id: list.reviews[0].id, status: "approved" }, { cookie });
  assert.equal(approve.json.ok, true);
  const pageAfter = await (await fetch(`${BASE}/shop/LC-009`)).text();
  assert.ok(pageAfter.includes("Beautiful glow and careful packaging"));
  assert.ok(pageAfter.includes("verified review"));
  ok("admin approval publishes the review with rating summary");

  // 7. Invoice/receipt PDF for the verified customer + admin packing slip.
  const receipt = await fetch(`${BASE}/api/orders/receipt`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderNumber, phone: customer.phone }),
  });
  assert.equal(receipt.status, 200);
  const pdf = Buffer.from(await receipt.arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  const orders = await (await fetch(`${BASE}/api/admin/orders`, { headers: { cookie } })).json();
  const packing = await fetch(
    `${BASE}/api/admin/orders/invoice?id=${orders.orders[0].id}&type=packing`,
    { headers: { cookie } });
  assert.equal(packing.status, 200);
  assert.equal(Buffer.from(await packing.arrayBuffer()).subarray(0, 4).toString(), "%PDF");
  const unauth = await fetch(`${BASE}/api/admin/orders/invoice?id=${orders.orders[0].id}`);
  assert.equal(unauth.status, 401);
  ok("invoice PDF + packing slip generate; admin PDF refuses signed-out");

  // 8. Consent decline: with no PostHog key configured locally nothing
  //    loads; the consent gate itself is unit-tested (analyticsAllowed).
  //    Here we assert the homepage ships no PostHog script tag.
  const home = await (await fetch(`${BASE}/`)).text();
  assert.ok(!home.includes("posthog"), "no analytics script without consent/config");
  ok("no analytics loaded by default (consent-gated)");

  // 9. Gift wrap stays hidden/off at ₹0 and cannot be charged.
  const config = await (await fetch(`${BASE}/api/payments/config`)).json();
  assert.equal(config.giftWrapFee, 0);
  const wrapQuote = await post("/api/payments/quote", {
    items: [{ id: "LC-009", q: 1 }], giftWrap: true,
  });
  assert.equal(wrapQuote.json.giftWrapFee, 0);
  assert.equal(wrapQuote.json.total, 450);
  ok("gift wrap off by default, never charged at ₹0");

  // 10. Launch readiness + new content pages respond.
  const launch = await (await fetch(`${BASE}/api/admin/launch-readiness`, { headers: { cookie } })).json();
  assert.equal(launch.ok, true);
  assert.ok(launch.checks.some((c) => c.id === "delivery" && c.ok));
  for (const path of ["/candle-care", "/gifting-guide", "/faq", "/manifest.webmanifest", "/offline.html", "/sw.js"]) {
    const r = await fetch(`${BASE}${path}`);
    assert.equal(r.status, 200, path);
  }
  ok("launch checklist API + content/PWA surfaces respond");

  console.log(`\nE2E local: ${passed} checks passed`);
} finally {
  try { process.kill(-server.pid, "SIGTERM"); } catch { server.kill("SIGTERM"); }
}
