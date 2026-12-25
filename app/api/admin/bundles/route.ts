import { isAdmin } from "@/lib/loyalty/admin-auth";
import { bad, json } from "@/lib/loyalty/http";
import { deleteBundle, listBundles, saveBundle } from "@/lib/round4";
import { revalidateTag } from "next/cache";
import { CATALOGUE_CACHE_TAG } from "@/lib/products-server";
import { logError } from "@/lib/log";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  try {
    return json({ ok: true, bundles: await listBundles() });
  } catch (e) {
    logError("[admin] bundles load failed", e);
    return bad("Could not load the bundles.", 500);
  }
}

// POST { id?, name, description, price, items: [{id, qty}], active }
export async function POST(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  let body: { id?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  try {
    const r = await saveBundle(body, typeof body.id === "string" ? body.id : undefined);
    if (!r.ok) return bad(r.message);
    revalidateTag(CATALOGUE_CACHE_TAG);
    return json({ ok: true, bundle: r.bundle });
  } catch (e) {
    logError("[admin] bundle save failed", e);
    return bad("Could not save the bundle. Please try again.", 500);
  }
}

export async function DELETE(req: Request) {
  if (!(await isAdmin())) return bad("Please sign in first.", 401);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id) return bad("Please choose a bundle to delete.");
  try {
    const done = await deleteBundle(id);
    if (!done) return bad("This bundle was not found. Please refresh the page.", 404);
    revalidateTag(CATALOGUE_CACHE_TAG);
    return json({ ok: true });
  } catch (e) {
    logError("[admin] bundle delete failed", e);
    return bad("Could not delete the bundle. Please try again.", 500);
  }
}
