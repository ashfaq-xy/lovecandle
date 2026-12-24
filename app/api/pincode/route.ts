import { json } from "@/lib/loyalty/http";
import { lookupPinCode, pinAreaLabel } from "@/lib/pincode";

export const dynamic = "force-dynamic";

// GET /api/pincode?pin=110017 — verify a delivery PIN code and return
// its area, district and state for display at checkout.
export async function GET(req: Request) {
  const pin = new URL(req.url).searchParams.get("pin")?.trim() ?? "";
  if (!/^[1-9]\d{5}$/.test(pin)) {
    return json({ ok: false, status: "invalid", message: "Please enter a valid 6-digit PIN code." }, 400);
  }
  const result = await lookupPinCode(pin);
  if (result.status === "ok") {
    return json({ ok: true, status: "ok", area: result.area, district: result.district, state: result.state, label: pinAreaLabel(result) });
  }
  if (result.status === "invalid") {
    return json({ ok: false, status: "invalid", message: "Please enter a valid PIN code." });
  }
  return json({ ok: false, status: "unavailable" });
}
