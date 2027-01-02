import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { findOrderForCustomer } from "@/lib/orders";
import { createReview } from "@/lib/reviews";
import { processReviewPhoto } from "@/lib/review-photo";
import { REVIEW_PHOTO_MAX_BYTES } from "@/lib/review-photo-core";
import { GENERIC_LOOKUP_ERROR, parseLookupPhone, parseOrderNumber } from "@/lib/round2-core";
import { validateReview } from "@/lib/round3-core";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

// POST { orderNumber, phone, productId, rating, body, name } as JSON, or
// the same fields as multipart form data with an optional "photo" file.
// A review can only be written against a real order containing that
// product, verified by order number + mobile number. It is held for
// admin moderation and never shown until approved.
export async function POST(req: Request) {
  if (await dbRateLimited(`review:${clientIp(req)}`, 10)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: Record<string, unknown>;
  let photoFile: File | null = null;
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try { form = await req.formData(); } catch { return bad(GENERIC_LOOKUP_ERROR, 404); }
    body = Object.fromEntries(
      [...form.entries()].filter(([, v]) => typeof v === "string")
    ) as Record<string, unknown>;
    if (typeof body.rating === "string") body.rating = Number(body.rating);
    const f = form.get("photo");
    if (f instanceof File && f.size > 0) photoFile = f;
  } else {
    try { body = await req.json(); } catch { return bad(GENERIC_LOOKUP_ERROR, 404); }
  }
  const prefix = parseOrderNumber(body.orderNumber);
  const phone = parseLookupPhone(body.phone);
  if (!prefix || !phone) return bad(GENERIC_LOOKUP_ERROR, 404);
  const input = validateReview(body);
  if ("error" in input) return bad(input.error);
  const productId = typeof body.productId === "string" ? body.productId : "";
  try {
    const order = await findOrderForCustomer(prefix, phone);
    if (!order) return bad(GENERIC_LOOKUP_ERROR, 404);
    const eligible =
      (order.status === "paid" || order.source === "whatsapp") &&
      order.lines.some((l) => l.id === productId);
    if (!eligible) {
      return bad("This order does not include that candle, or payment is not complete yet. Please check the order number, or message us on WhatsApp.");
    }
    // Optional photo: checked from its header before any decoding
    // (bomb dimensions rejected), stored only as our resized JPEG copy.
    // It stays hidden with the pending review until admin approval.
    let photo: Buffer | null = null;
    if (photoFile) {
      if (photoFile.size > REVIEW_PHOTO_MAX_BYTES) {
        return bad("That photo is larger than 5 MB. Please choose a smaller photo.");
      }
      const processed = await processReviewPhoto(
        Buffer.from(await photoFile.arrayBuffer())
      );
      if (!processed.ok) return bad(processed.error);
      photo = processed.jpeg;
    }
    const result = await createReview({
      orderId: order.id, productId,
      rating: input.rating, body: input.body, name: input.name, photo,
    });
    if (result === "duplicate") {
      return bad("You have already reviewed this candle for this order. Thank you!");
    }
    return json({
      ok: true,
      message: "Thank you! Your review has been received and will appear on the product page once we have checked it.",
    });
  } catch (e) {
    logError("[reviews] create failed", e);
    return bad("We could not save your review. Please try again, or message us on WhatsApp.", 500);
  }
}
