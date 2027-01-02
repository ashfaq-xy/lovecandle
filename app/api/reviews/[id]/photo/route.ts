import { reviewPhoto } from "@/lib/reviews";

export const dynamic = "force-dynamic";

// GET /api/reviews/<id>/photo — the customer's review photo, served only
// once the review is approved. A pending or rejected review's photo is
// never public (404, same as a review with no photo).
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const photo = await reviewPhoto(id, { admin: false }).catch(() => null);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
