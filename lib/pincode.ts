import "server-only";

// India PIN code lookup via the free India Post data API
// (api.postalpincode.in, no key). Results are cached in memory;
// a lookup failure is reported as "unavailable" so a service outage
// never blocks a genuine order — only a PIN the API says does not
// exist is "invalid".

export type PinLookup =
  | { status: "ok"; area: string; district: string; state: string }
  | { status: "invalid" }
  | { status: "unavailable" };

const cache = new Map<string, PinLookup>();
const CACHE_MAX = 500; // bounded: oldest entries are evicted first

export async function lookupPinCode(pin: string): Promise<PinLookup> {
  if (!/^[1-9]\d{5}$/.test(pin)) return { status: "invalid" };
  const hit = cache.get(pin);
  if (hit) return hit;
  let result: PinLookup;
  try {
    const r = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/json" },
    });
    if (!r.ok) return { status: "unavailable" };
    const j = (await r.json()) as Array<{
      Status?: string;
      PostOffice?: Array<{ Name?: string; District?: string; State?: string }> | null;
    }>;
    const first = Array.isArray(j) ? j[0] : undefined;
    const office = first?.PostOffice?.[0];
    if (first?.Status === "Success" && office?.Name) {
      result = {
        status: "ok",
        area: office.Name,
        district: office.District ?? "",
        state: office.State ?? "",
      };
    } else if (first?.Status === "Error") {
      result = { status: "invalid" };
    } else {
      return { status: "unavailable" };
    }
  } catch {
    return { status: "unavailable" };
  }
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(pin, result);
  return result;
}

// District + state only. The post-office name for a PIN (e.g. "Distt.
// Court Complex") is not necessarily the customer's area, so it is
// never shown as if it were.
export const pinAreaLabel = (p: PinLookup): string =>
  p.status === "ok" ? [p.district, p.state].filter(Boolean).join(", ") : "";
