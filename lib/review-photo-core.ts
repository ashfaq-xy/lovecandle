// Review photo safety gate (2 Jan 2027), pure and testable.
//
// A tiny file can claim enormous pixel dimensions in its header (the
// "decompression bomb" from the reel Ashfaq shared: 31 KB PNG claiming
// 16000x16000, ~1 GB of RAM to open). File-size and extension checks do
// not stop that, so the real type is sniffed from magic bytes and the
// pixel dimensions are read from the header and capped BEFORE any image
// decoder touches the file. Only then is a resized, re-encoded copy
// stored; the original upload is never served.

export const REVIEW_PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const REVIEW_PHOTO_MAX_DIMENSION = 8000; // px, either side
export const REVIEW_PHOTO_MAX_PIXELS = 25_000_000; // 25 megapixels total
export const REVIEW_PHOTO_STORED_MAX_DIMENSION = 1200; // px, stored copy

export type ReviewPhotoType = "jpeg" | "png" | "webp";

export interface ReviewPhotoInfo {
  type: ReviewPhotoType;
  width: number;
  height: number;
}

export type ReviewPhotoCheck =
  | { ok: true; info: ReviewPhotoInfo }
  | { ok: false; error: string };

const TOO_BIG_FILE = "That photo is larger than 5 MB. Please choose a smaller photo.";
const NOT_A_PHOTO = "That file is not a photo we can accept. Please choose a JPG, PNG or WebP photo.";
const TOO_MANY_PIXELS =
  "That photo's dimensions are too large. Please choose a smaller photo.";

/** Sniff the real type from magic bytes; the file name is never trusted. */
export function sniffPhotoType(buf: Uint8Array): ReviewPhotoType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return "png";
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && // RIFF
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50 // WEBP
  ) return "webp";
  return null;
}

const u16be = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const u32be = (b: Uint8Array, o: number) =>
  b[o] * 0x1000000 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
const u24le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);

/** Read pixel dimensions from the header only — no decoding. */
export function photoDimensions(
  buf: Uint8Array,
  type: ReviewPhotoType
): { width: number; height: number } | null {
  if (type === "png") {
    // IHDR is the first chunk: width/height are big-endian u32 at 16/20.
    if (buf.length < 24) return null;
    const ihdr = String.fromCharCode(buf[12], buf[13], buf[14], buf[15]);
    if (ihdr !== "IHDR") return null;
    return { width: u32be(buf, 16), height: u32be(buf, 20) };
  }
  if (type === "jpeg") {
    // Walk markers until a Start-Of-Frame segment carries the size.
    let o = 2;
    while (o + 9 < buf.length) {
      if (buf[o] !== 0xff) return null;
      const marker = buf[o + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        o += 2;
        continue;
      }
      const len = u16be(buf, o + 2);
      if (len < 2) return null;
      const isSof =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return { height: u16be(buf, o + 5), width: u16be(buf, o + 7) };
      }
      o += 2 + len;
    }
    return null;
  }
  // WebP: VP8X (extended), VP8L (lossless) or VP8 (lossy) chunk at 12.
  if (buf.length < 30) return null;
  const chunk = String.fromCharCode(buf[12], buf[13], buf[14], buf[15]);
  if (chunk === "VP8X") {
    return { width: u24le(buf, 24) + 1, height: u24le(buf, 27) + 1 };
  }
  if (chunk === "VP8L") {
    if (buf[20] !== 0x2f) return null;
    const bits =
      buf[21] | (buf[22] << 8) | (buf[23] << 16) | (buf[24] << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8 ") {
    // Lossy keyframe: 14-bit width/height after the 3-byte frame tag and
    // the 3-byte start code at offset 23.
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    const w = (buf[26] | (buf[27] << 8)) & 0x3fff;
    const h = (buf[28] | (buf[29] << 8)) & 0x3fff;
    return { width: w, height: h };
  }
  return null;
}

/**
 * Full pre-decode gate: size, real type, header dimensions, pixel caps.
 * Anything failing here is rejected before an image library sees it.
 */
export function checkReviewPhoto(buf: Uint8Array): ReviewPhotoCheck {
  if (buf.length === 0) return { ok: false, error: NOT_A_PHOTO };
  if (buf.length > REVIEW_PHOTO_MAX_BYTES) return { ok: false, error: TOO_BIG_FILE };
  const type = sniffPhotoType(buf);
  if (!type) return { ok: false, error: NOT_A_PHOTO };
  const dims = photoDimensions(buf, type);
  if (!dims || dims.width < 1 || dims.height < 1) return { ok: false, error: NOT_A_PHOTO };
  if (
    dims.width > REVIEW_PHOTO_MAX_DIMENSION ||
    dims.height > REVIEW_PHOTO_MAX_DIMENSION ||
    dims.width * dims.height > REVIEW_PHOTO_MAX_PIXELS
  ) {
    return { ok: false, error: TOO_MANY_PIXELS };
  }
  return { ok: true, info: { type, width: dims.width, height: dims.height } };
}
