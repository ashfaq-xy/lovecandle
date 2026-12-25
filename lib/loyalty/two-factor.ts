import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";
import { pgPool } from "@/lib/db";
import { twoFactorEncryptionKeys } from "./crypto";

// Admin two-factor authentication (TOTP, RFC 6238) — self-hosted, no
// API key or paid service. Design rules, in order of importance:
//  1. No lockout: until enrollment is confirmed with a correct code,
//     sign-in stays password-only. A half-finished setup changes
//     nothing.
//  2. The TOTP secret is stored AES-256-GCM encrypted (key derived
//     from ADMIN_SECRET / CLAIM_SECRET) and is only ever shown once,
//     on the signed-in admin's enrollment screen.
//  3. Recovery codes are shown once at enrollment; only their hashes
//     are stored, and each works exactly once.
//  4. Fail closed: if the database or secret decryption fails, sign-in
//     is refused with a "try again shortly" message instead of silently
//     dropping to password-only. The refusal is temporary (it clears
//     when the database does), so the owner is never permanently locked
//     out, but an outage can never downgrade security.

const ISSUER = "LOVE CANDLE";
const ACCOUNT = "admin";
const PENDING_TTL_MS = 30 * 60 * 1000;
const RECOVERY_CODE_COUNT = 10;

// --- Base32 (RFC 4648, no padding) ------------------------------------------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// --- TOTP (SHA1, 6 digits, 30-second step) -----------------------------------
function totpAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 1_000_000).padStart(6, "0");
}

/** Returns the matched time step, or null. Window is ±1 step for clock
 *  drift; callers reject steps at or below the last one used, so a
 *  code cannot be replayed inside its validity window. */
export function matchTotpStep(secret: Buffer, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) {
    const expected = Buffer.from(totpAt(secret, s));
    const given = Buffer.from(code);
    if (expected.length === given.length && timingSafeEqual(expected, given)) return s;
  }
  return null;
}

// --- Secret encryption at rest (AES-256-GCM) ---------------------------------
function encryptSecret(plain: Buffer): string {
  const key = twoFactorEncryptionKeys()[0];
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}
function decryptSecret(stored: string): Buffer | null {
  const [v, ivB, tagB, dataB] = stored.split(".");
  if (v !== "v1" || !ivB || !tagB || !dataB) return null;
  for (const key of twoFactorEncryptionKeys()) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB, "base64url"));
      decipher.setAuthTag(Buffer.from(tagB, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(dataB, "base64url")), decipher.final()]);
    } catch { /* try the next key (secret rotation) */ }
  }
  return null;
}

// --- Recovery codes ------------------------------------------------------------
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newRecoveryCode(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}
const normalizeRecovery = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashRecovery = (code: string) =>
  createHash("sha256").update(`lc-admin-recovery:${normalizeRecovery(code)}`).digest("hex");

// --- Storage -------------------------------------------------------------------
interface TwoFactorRow {
  secret_enc: string | null;
  pending_secret_enc: string | null;
  pending_at: string | null;
  enabled: boolean;
  recovery_hashes: string[];
  last_step: number | null;
}

let tableReady: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pgPool()
      .query(
        `CREATE TABLE IF NOT EXISTS admin_2fa (
           id INT PRIMARY KEY CHECK (id = 1),
           secret_enc TEXT,
           pending_secret_enc TEXT,
           pending_at TIMESTAMPTZ,
           enabled BOOLEAN NOT NULL DEFAULT FALSE,
           recovery_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
           last_step BIGINT,
           enabled_at TIMESTAMPTZ,
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      )
      .then(() => undefined)
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// In-memory fallback for local development only (mirrors the login guard).
const g = globalThis as unknown as { __lc2fa?: TwoFactorRow | null };
const useMemory = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== "production";

async function readRow(): Promise<TwoFactorRow | null> {
  if (!process.env.DATABASE_URL) return useMemory() ? (g.__lc2fa ?? null) : null;
  await ensureTable();
  const { rows } = await pgPool().query(
    "SELECT secret_enc, pending_secret_enc, pending_at, enabled, recovery_hashes, last_step FROM admin_2fa WHERE id = 1"
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    secret_enc: r.secret_enc,
    pending_secret_enc: r.pending_secret_enc,
    pending_at: r.pending_at ? new Date(r.pending_at).toISOString() : null,
    enabled: Boolean(r.enabled),
    recovery_hashes: Array.isArray(r.recovery_hashes) ? r.recovery_hashes : [],
    last_step: r.last_step === null ? null : Number(r.last_step),
  };
}

async function writeRow(row: TwoFactorRow): Promise<void> {
  if (!process.env.DATABASE_URL) {
    if (!useMemory()) throw new Error("Database is not configured");
    g.__lc2fa = row;
    return;
  }
  await ensureTable();
  await pgPool().query(
    `INSERT INTO admin_2fa (id, secret_enc, pending_secret_enc, pending_at, enabled, recovery_hashes, last_step, enabled_at, updated_at)
     VALUES (1, $1, $2, $3, $4, $5::jsonb, $6, CASE WHEN $4 THEN now() ELSE NULL END, now())
     ON CONFLICT (id) DO UPDATE SET
       secret_enc = EXCLUDED.secret_enc,
       pending_secret_enc = EXCLUDED.pending_secret_enc,
       pending_at = EXCLUDED.pending_at,
       enabled = EXCLUDED.enabled,
       recovery_hashes = EXCLUDED.recovery_hashes,
       last_step = EXCLUDED.last_step,
       enabled_at = CASE WHEN EXCLUDED.enabled AND NOT admin_2fa.enabled THEN now()
                         WHEN EXCLUDED.enabled THEN admin_2fa.enabled_at ELSE NULL END,
       updated_at = now()`,
    [
      row.secret_enc,
      row.pending_secret_enc,
      row.pending_at,
      row.enabled,
      JSON.stringify(row.recovery_hashes),
      row.last_step,
    ]
  );
}

const emptyRow = (): TwoFactorRow => ({
  secret_enc: null, pending_secret_enc: null, pending_at: null,
  enabled: false, recovery_hashes: [], last_step: null,
});

const pendingFresh = (row: TwoFactorRow | null): boolean =>
  Boolean(row?.pending_secret_enc && row.pending_at && Date.now() - new Date(row.pending_at).getTime() < PENDING_TTL_MS);

// --- Public API ------------------------------------------------------------------

export async function twoFactorStatus(): Promise<{ enabled: boolean; pending: boolean; recoveryCodesLeft: number; unavailable: boolean }> {
  try {
    const row = await readRow();
    return {
      enabled: Boolean(row?.enabled && row.secret_enc),
      pending: pendingFresh(row),
      recoveryCodesLeft: row?.recovery_hashes.length ?? 0,
      unavailable: false,
    };
  } catch (e) {
    // Fail closed: callers must refuse sign-in rather than assume 2FA
    // is off when its state cannot be read.
    console.error("[admin] 2FA status check failed", e);
    return { enabled: false, pending: false, recoveryCodesLeft: 0, unavailable: true };
  }
}

/** Start (or restart) enrollment. Returns the secret + QR for the
 *  signed-in admin screen only. Sign-in is unaffected until confirm. */
export async function beginTwoFactorEnrollment(): Promise<{ secret: string; qrDataUrl: string }> {
  const row = (await readRow()) ?? emptyRow();
  if (row.enabled) throw new Error("Two-factor authentication is already on. Turn it off first to set it up again.");
  const secret = randomBytes(20);
  row.pending_secret_enc = encryptSecret(secret);
  row.pending_at = new Date().toISOString();
  await writeRow(row);
  const secretBase32 = base32Encode(secret);
  const otpauth =
    `otpauth://totp/${encodeURIComponent(ISSUER)}:${encodeURIComponent(ACCOUNT)}` +
    `?secret=${secretBase32}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=6&period=30`;
  const qrDataUrl = await QRCode.toDataURL(otpauth, { width: 240, margin: 2 });
  return { secret: secretBase32, qrDataUrl };
}

/** Confirm enrollment with a code from the authenticator app. Only a
 *  correct code turns 2FA on; returns the one-time recovery codes. */
export async function confirmTwoFactorEnrollment(code: string): Promise<{ recoveryCodes: string[] } | null> {
  const row = await readRow();
  if (!row || row.enabled || !pendingFresh(row) || !row.pending_secret_enc) return null;
  const secret = decryptSecret(row.pending_secret_enc);
  if (!secret) return null;
  const step = matchTotpStep(secret, code.trim());
  if (step === null) return null;
  const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
  row.secret_enc = row.pending_secret_enc;
  row.pending_secret_enc = null;
  row.pending_at = null;
  row.enabled = true;
  row.recovery_hashes = recoveryCodes.map(hashRecovery);
  row.last_step = step; // the enrollment code itself cannot be replayed at sign-in
  await writeRow(row);
  return { recoveryCodes };
}

/** Check a sign-in code: 6-digit TOTP, or a one-time recovery code.
 *  "not-enabled" only when 2FA is genuinely off. Database/decrypt
 *  failures return "unavailable" and sign-in must be refused
 *  (fail closed), never downgraded to password-only. */
export async function verifyTwoFactorCode(code: string): Promise<"ok" | "bad" | "not-enabled" | "unavailable"> {
  let row: TwoFactorRow | null;
  try {
    row = await readRow();
  } catch (e) {
    console.error("[admin] 2FA check failed; refusing sign-in (fail closed)", e);
    return "unavailable";
  }
  if (!row?.enabled || !row.secret_enc) return "not-enabled";
  const given = code.trim();
  if (/^\d{6}$/.test(given)) {
    const secret = decryptSecret(row.secret_enc);
    if (!secret) {
      // Secret unreadable (e.g. every env secret rotated at once).
      // Fail closed: refuse sign-in instead of password-only. Recovery
      // codes below still work, as they do not need the TOTP secret.
      console.error("[admin] 2FA secret could not be decrypted; refusing TOTP sign-in (fail closed)");
      return "unavailable";
    }
    const step = matchTotpStep(secret, given);
    if (step === null || (row.last_step !== null && step <= row.last_step)) return "bad";
    row.last_step = step;
    await writeRow(row).catch((e) => console.error("[admin] could not record 2FA step", e));
    return "ok";
  }
  // Recovery code: compare hashes, consume on success.
  const hash = hashRecovery(given);
  const idx = row.recovery_hashes.findIndex((h) => {
    const a = Buffer.from(h), b = Buffer.from(hash);
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (idx === -1) return "bad";
  row.recovery_hashes = row.recovery_hashes.filter((_, i) => i !== idx);
  await writeRow(row);
  return "ok";
}

export async function disableTwoFactor(): Promise<void> {
  await writeRow(emptyRow());
}
