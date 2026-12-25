import "server-only";
import { cookies } from "next/headers";
import { adminTokenVersion } from "./crypto";
import { ensureCoreTables, hasDb, pgPool, useMemoryDb } from "../db";
import { sessionVersionAccepted } from "../round2-core";
import { logError } from "@/lib/log";

export const ADMIN_COOKIE = "lc_admin";
export const claimCookieName = (hash: string) => `lcr_${hash.slice(0, 10)}`;

// Admin session versioning: the version lives in store_settings and is
// bumped when 2FA is turned on/off (and can be bumped manually in the DB
// after a password change), which signs out every older session. The
// initial version is 1 and legacy tokens (no version) are accepted only
// at version 1, so deploying this never locks the owner out.
const g = globalThis as unknown as { __lcSessionVersion?: number };
let cached: { version: number; at: number } | null = null;

export async function getAdminSessionVersion(): Promise<number> {
  if (cached && Date.now() - cached.at < 30_000) return cached.version;
  if (!hasDb()) return g.__lcSessionVersion ?? 1;
  try {
    await ensureCoreTables();
    const { rows } = await pgPool().query(
      "SELECT value FROM store_settings WHERE key='admin_session_version'"
    );
    const version = rows.length ? Math.max(1, Number(rows[0].value) || 1) : 1;
    cached = { version, at: Date.now() };
    return version;
  } catch (e) {
    // Availability over strictness here: with the DB down the admin APIs
    // cannot do anything anyway, and the owner must never be locked out
    // by a database hiccup. Signature + expiry are still verified.
    logError("[admin] session version read failed", e);
    return cached?.version ?? 1;
  }
}

export async function bumpAdminSessionVersion(): Promise<number> {
  const next = (await getAdminSessionVersion()) + 1;
  cached = { version: next, at: Date.now() };
  if (!hasDb()) {
    if (useMemoryDb()) g.__lcSessionVersion = next;
    return next;
  }
  try {
    await ensureCoreTables();
    await pgPool().query(
      `INSERT INTO store_settings (key, value) VALUES ('admin_session_version',$1)
       ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
      [String(next)]
    );
  } catch (e) {
    logError("[admin] session version bump failed", e);
  }
  return next;
}

export async function isAdmin(): Promise<boolean> {
  const version = adminTokenVersion((await cookies()).get(ADMIN_COOKIE)?.value);
  if (version === null) return false;
  return sessionVersionAccepted(version, await getAdminSessionVersion());
}
