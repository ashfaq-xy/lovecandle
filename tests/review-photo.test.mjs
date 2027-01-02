// Review photo upload safety (2 Jan 2027). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  checkReviewPhoto,
  REVIEW_PHOTO_MAX_BYTES,
} from "../lib/review-photo-core.ts";

// Minimal PNG header claiming the given dimensions (the bomb shape:
// tiny file, enormous claimed pixels).
function pngHeader(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

test("bomb photo (16000x16000 in a tiny file) is rejected before decoding", () => {
  const bomb = pngHeader(16000, 16000);
  assert.ok(bomb.length < 1024);
  const r = checkReviewPhoto(bomb);
  assert.equal(r.ok, false);
  assert.match(r.error, /dimensions are too large/);
});

test("dimension and total-pixel caps both hold", () => {
  assert.equal(checkReviewPhoto(pngHeader(8001, 10)).ok, false);
  assert.equal(checkReviewPhoto(pngHeader(6000, 5000)).ok, false); // 30 MP
  assert.equal(checkReviewPhoto(pngHeader(4000, 3000)).ok, true); // 12 MP phone photo
});

test("wrong type is rejected by magic bytes, whatever the name claims", () => {
  assert.equal(checkReviewPhoto(Buffer.from("GIF89a not a photo")).ok, false);
  assert.equal(checkReviewPhoto(Buffer.from("<html>hello</html>")).ok, false);
  assert.equal(checkReviewPhoto(Buffer.alloc(0)).ok, false);
});

test("file larger than 5 MB is rejected", async () => {
  const big = Buffer.alloc(REVIEW_PHOTO_MAX_BYTES + 1);
  pngHeader(100, 100).copy(big, 0);
  const r = checkReviewPhoto(big);
  assert.equal(r.ok, false);
  assert.match(r.error, /larger than 5 MB/);
});

test("real JPEG/PNG/WebP photos pass with correct dimensions", async () => {
  for (const make of [
    () => sharp({ create: { width: 640, height: 480, channels: 3, background: "#c96" } }).jpeg().toBuffer(),
    () => sharp({ create: { width: 320, height: 240, channels: 3, background: "#69c" } }).png().toBuffer(),
    () => sharp({ create: { width: 200, height: 150, channels: 3, background: "#9c6" } }).webp().toBuffer(),
  ]) {
    const buf = await make();
    const r = checkReviewPhoto(buf);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(r.info.width > 0 && r.info.height > 0);
  }
});

import { readFileSync } from "node:fs";

test("photo is public only after approval, and reject deletes it", () => {
  const reviews = readFileSync(new URL("../lib/reviews.ts", import.meta.url), "utf8");
  // Public photo query is gated on approved status.
  assert.match(reviews, /WHERE id=\$1 AND status='approved'/);
  // Rejecting clears the stored photo in the same update.
  assert.match(reviews, /photo = CASE WHEN \$2='rejected' THEN NULL ELSE photo END/);
  // New reviews (and their photos) start pending, never public.
  assert.match(reviews, /status: "pending"/);
  const publicRoute = readFileSync(
    new URL("../app/api/reviews/[id]/photo/route.ts", import.meta.url), "utf8");
  assert.match(publicRoute, /admin: false/);
  const adminRoute = readFileSync(
    new URL("../app/api/admin/reviews/[id]/photo/route.ts", import.meta.url), "utf8");
  assert.match(adminRoute, /isAdmin\(\)/);
});
