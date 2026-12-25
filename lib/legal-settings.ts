import "server-only";
import { unstable_cache } from "next/cache";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "./db";
import { logError } from "@/lib/log";

// Admin-editable legal/compliance fields (E-Commerce Rules 2020 + DPDP).
// Every field starts empty and is shown on the site only once the owner
// fills it in admin Settings — names are never invented in code.
export interface LegalSettings {
  legalName: string; // e.g. proprietor / registered business name
  grievanceOfficerName: string;
  grievanceOfficerDesignation: string;
  grievanceOfficerContact: string; // email and/or phone, as the owner writes it
  nodalContact: string;
  dataContact: string; // DPDP contact person for data questions
  countryOfOrigin: string;
}
export const EMPTY_LEGAL: LegalSettings = {
  legalName: "", grievanceOfficerName: "", grievanceOfficerDesignation: "",
  grievanceOfficerContact: "", nodalContact: "", dataContact: "", countryOfOrigin: "",
};
// Owner-confirmed 25 Dec 2026 (Ashfaq + Isha): legal name Isha,
// grievance contact is the WhatsApp number and support@lovecandle.in
// (brand email created 25 Dec 2026), made in Delhi, India.
// Shown until the owner saves different values in admin Settings;
// the grievance officer's name is still to be confirmed, so it is
// deliberately left blank rather than invented.
export const DEFAULT_LEGAL: LegalSettings = {
  ...EMPTY_LEGAL,
  legalName: "Isha",
  grievanceOfficerContact: "+91 8826069662 · support@lovecandle.in",
  countryOfOrigin: "India (made in Delhi)",
};
const KEYS: Record<keyof LegalSettings, string> = {
  legalName: "legal_name",
  grievanceOfficerName: "legal_grievance_name",
  grievanceOfficerDesignation: "legal_grievance_designation",
  grievanceOfficerContact: "legal_grievance_contact",
  nodalContact: "legal_nodal_contact",
  dataContact: "legal_data_contact",
  countryOfOrigin: "legal_country_of_origin",
};
export const LEGAL_CACHE_TAG = "legal-settings";

const g = globalThis as unknown as { __lcLegal?: LegalSettings };

async function readLegalSettings(): Promise<LegalSettings> {
  if (!hasDb()) return g.__lcLegal ?? DEFAULT_LEGAL;
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT key, value FROM store_settings WHERE key LIKE 'legal_%'"
    );
    const map = new Map(rows.map((r: { key: string; value: string }) => [r.key, r.value]));
    const out = { ...DEFAULT_LEGAL };
    (Object.keys(KEYS) as Array<keyof LegalSettings>).forEach((k) => {
      const v = (map.get(KEYS[k]) ?? "").trim();
      if (v) out[k] = v;
    });
    // Grievance contact always carries the support email alongside the
    // phone, even when an older admin-saved value has only the number.
    if (out.grievanceOfficerContact && !out.grievanceOfficerContact.includes("@")) {
      out.grievanceOfficerContact += " · support@lovecandle.in";
    }
    return out;
  } catch (e) {
    logError("[legal] settings read failed", e);
    return DEFAULT_LEGAL;
  }
}

/** Cached; admin Settings save revalidates the tag so edits show at once. */
export const getLegalSettings = unstable_cache(readLegalSettings, ["legal-settings"], {
  tags: [LEGAL_CACHE_TAG],
  revalidate: 300,
});

export async function setLegalSettings(s: LegalSettings): Promise<void> {
  const clean = { ...EMPTY_LEGAL };
  (Object.keys(KEYS) as Array<keyof LegalSettings>).forEach((k) => {
    clean[k] = String(s[k] ?? "").trim().replace(/\s+/g, " ").slice(0, 200);
  });
  if (!hasDb()) {
    if (useMemoryDb()) { g.__lcLegal = clean; return; }
    throw new Error("DATABASE_URL is not set");
  }
  await ensureCoreTables();
  const entries = (Object.keys(KEYS) as Array<keyof LegalSettings>).map(
    (k) => [KEYS[k], clean[k]] as const
  );
  const values = entries.map((_, i) => `($${i * 2 + 1},$${i * 2 + 2})`).join(",");
  await pgPool().query(
    `INSERT INTO store_settings (key, value) VALUES ${values}
     ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    entries.flatMap(([k, v]) => [k, v])
  );
}
