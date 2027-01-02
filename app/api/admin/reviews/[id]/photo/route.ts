import { isAdmin } from "@/lib/loyalty/admin-auth";
import { reviewPhoto } from "@/lib/reviews";

export const dynamic = "force-dynamic";

// GET /api/admin/reviews/<id>/photo — owner-only preview so a pending
// review photo can be seen before approve/reject. Never cached publicly.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdmin())) return new Response("Please sign in first.", { status: 401 });
  const { id } = await params;
  const photo = await reviewPhoto(id, { admin: true }).catch(() => null);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
