// Round-6 (checkout page + buyer/recipient fields) unit tests.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  validateCheckout, composeAddress, parseSavedCheckout,
  isValidMobile, isValidPincode, isValidEmail,
} from "../lib/checkout-core.ts";

const base = {
  buyerName: "Asha Buyer", buyerPhone: "9876543210", email: "",
  isGift: false, recipientName: "", recipientPhone: "", giftNote: "",
  house: "Flat 4B, Rose Apartments", street: "MG Road, Indiranagar",
  landmark: "", city: "Bengaluru", state: "Karnataka", pincode: "560038",
};

test("non-gift checkout: buyer is the delivery identity, address composed", () => {
  const v = validateCheckout(base);
  assert.equal(v.ok, true);
  assert.equal(v.value.name, "Asha Buyer");
  assert.equal(v.value.phone, "9876543210");
  assert.equal(v.value.buyerName, "Asha Buyer");
  assert.equal(v.value.isGift, false);
  assert.equal(v.value.address, "Flat 4B, Rose Apartments, MG Road, Indiranagar, Bengaluru, Karnataka");
  assert.equal(v.value.email, undefined);
});

test("gift checkout: recipient is delivery identity, buyer kept for contact", () => {
  const v = validateCheckout({
    ...base, email: "asha@example.com", isGift: true,
    recipientName: "Riya Friend", recipientPhone: "+91 98111 22222",
    giftNote: "Happy birthday!", landmark: "Metro station",
  });
  assert.equal(v.ok, true);
  assert.equal(v.value.name, "Riya Friend");
  assert.equal(v.value.phone, "9811122222");
  assert.equal(v.value.buyerPhone, "9876543210");
  assert.equal(v.value.email, "asha@example.com");
  assert.match(v.value.address, /Near Metro station/);
  assert.equal(v.value.giftNote, "Happy birthday!");
});

test("every required field reports its own error", () => {
  const v = validateCheckout({
    buyerName: "", buyerPhone: "123", email: "not-an-email",
    isGift: true, recipientName: "", recipientPhone: "555",
    house: "", street: "", city: "", state: "", pincode: "0123",
  });
  assert.equal(v.ok, false);
  for (const k of ["buyerName", "buyerPhone", "email", "recipientName",
    "recipientPhone", "house", "street", "city", "state", "pincode"]) {
    assert.ok(v.errors[k], `missing error for ${k}`);
  }
  assert.equal(v.firstError, v.errors.buyerName);
});

test("landmark and email are optional; bad email is rejected", () => {
  assert.equal(validateCheckout({ ...base, landmark: "", email: "" }).ok, true);
  assert.equal(validateCheckout({ ...base, email: "a@b" }).ok, false);
  assert.equal(isValidEmail("a@b.co"), true);
});

test("legacy payload (name/phone/address) still validates", () => {
  const v = validateCheckout({
    name: "Old Customer", phone: "9812345678",
    address: "12, Some Street, Some Area, Delhi", pincode: "110017",
  });
  assert.equal(v.ok, true);
  assert.equal(v.value.name, "Old Customer");
  assert.equal(v.value.buyerName, "Old Customer");
  assert.equal(v.value.address, "12, Some Street, Some Area, Delhi");
  assert.equal(v.value.house, "");
});

test("phone/PIN helpers", () => {
  assert.equal(isValidMobile("6876543210"), true);
  assert.equal(isValidMobile("5876543210"), false);
  assert.equal(isValidPincode("110017"), true);
  assert.equal(isValidPincode("010017"), false);
  assert.equal(composeAddress({ house: "H1", street: "S1", city: "C", state: "ST" }), "H1, S1, C, ST");
});

test("saved address round-trips and rejects junk", () => {
  const saved = JSON.stringify({
    v: 1, buyerName: "Asha", buyerPhone: "9876543210", email: "",
    house: "Flat 4B", street: "MG Road", landmark: "", city: "Bengaluru",
    state: "Karnataka", pincode: "560038",
  });
  assert.equal(parseSavedCheckout(saved).house, "Flat 4B");
  assert.equal(parseSavedCheckout(null), null);
  assert.equal(parseSavedCheckout("not json"), null);
  assert.equal(parseSavedCheckout(JSON.stringify({ v: 2 })), null);
});

test("drawer has one scroll area and links to /checkout; form left the drawer", () => {
  const drawer = readFileSync(new URL("../components/CartDrawer.tsx", import.meta.url), "utf8");
  assert.match(drawer, /drawer-scroll/);
  assert.match(drawer, /href="\/checkout"/);
  assert.doesNotMatch(drawer, /<CheckoutForm|<PayOnline/);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.drawer-scroll\{flex:1 1 auto;min-height:0;overflow-y:auto/);
  assert.match(css, /\.drawer-f\{flex:none;overflow:visible;max-height:none\}/);
  assert.ok(existsSync(new URL("../app/checkout/page.tsx", import.meta.url)));
  assert.ok(!existsSync(new URL("../components/PayOnline.tsx", import.meta.url)));
});

test("PIN label is district + state only, never the post-office name", () => {
  const pin = readFileSync(new URL("../lib/pincode.ts", import.meta.url), "utf8");
  assert.match(pin, /\[p\.district, p\.state\]/);
  assert.doesNotMatch(pin, /\[p\.area, p\.district, p\.state\]/);
});

test("checkout page is noindex and out of robots/sitemap surfaces", () => {
  const page = readFileSync(new URL("../app/checkout/page.tsx", import.meta.url), "utf8");
  assert.match(page, /index: false/);
  const robots = readFileSync(new URL("../app/robots.ts", import.meta.url), "utf8");
  assert.match(robots, /"\/checkout"/);
});
