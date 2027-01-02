import "server-only";
import sharp from "sharp";
import {
  checkReviewPhoto,
  REVIEW_PHOTO_MAX_PIXELS,
  REVIEW_PHOTO_STORED_MAX_DIMENSION,
} from "./review-photo-core";

/**
 * Turn an uploaded review photo into the only copy we ever store/serve:
 * header-checked first (bomb dimensions rejected before decoding), then
 * decoded with a hard pixel cap, auto-rotated, resized to at most
 * 1200px, and re-encoded as JPEG — which also strips EXIF (including
 * any location data) because sharp drops metadata unless told to keep it.
 * The original upload bytes are discarded.
 */
export async function processReviewPhoto(
  input: Buffer
): Promise<{ ok: true; jpeg: Buffer } | { ok: false; error: string }> {
  const check = checkReviewPhoto(input);
  if (!check.ok) return check;
  try {
    const jpeg = await sharp(input, {
      limitInputPixels: REVIEW_PHOTO_MAX_PIXELS,
      failOn: "error",
    })
      .rotate()
      .resize({
        width: REVIEW_PHOTO_STORED_MAX_DIMENSION,
        height: REVIEW_PHOTO_STORED_MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return { ok: true, jpeg };
  } catch {
    return {
      ok: false,
      error: "That photo could not be read. Please choose a JPG, PNG or WebP photo.",
    };
  }
}
