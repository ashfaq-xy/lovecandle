import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { logError } from "@/lib/log";

// Unambiguous alphabet (no 0/O/1/I) for codes customers may type by hand.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(len = 12): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export const newQrCode = () => randomCode(12);
export const newCouponCode = () => `LOVE${randomCode(10)}`; // ~50 bits; older shorter codes keep working

export const hashCode = (code: string) =>
  createHash("sha256").update(code.trim().toUpperCase()).digest("hex");

// Separate secrets per purpose, each falling back to CLAIM_SECRET so the
// site keeps working until Ashfaq sets them in Vercel (ADMIN_SECRET,
// CAPTCHA_SECRET — each at least 32 characters).
const secretFor = (name: "CLAIM_SECRET" | "ADMIN_SECRET" | "CAPTCHA_SECRET") => {
  const specific = process.env[name];
  if (specific && specific.length >= 32) return specific;
  if (specific) logError(`[secrets] ${name} is shorter than 32 characters; falling back to CLAIM_SECRET`);
  const s = process.env.CLAIM_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("CLAIM_SECRET is not set");
  return "dev-only-claim-secret-change-me";
};

/** AES-256 keys for encrypting the admin 2FA secret at rest, newest
 *  first. Encryption uses the first key (ADMIN_SECRET when set, else
 *  CLAIM_SECRET); decryption tries every key, so setting ADMIN_SECRET
 *  later never makes an enrolled 2FA secret unreadable. */
export function twoFactorEncryptionKeys(): Buffer[] {
  const derive = (s: string) => createHash("sha256").update(`lc-admin-2fa:${s}`).digest();
  const keys: Buffer[] = [];
  const admin = process.env.ADMIN_SECRET;
  if (admin && admin.length >= 32) keys.push(derive(admin));
  keys.push(derive(secretFor("CLAIM_SECRET")));
  return keys.filter((k, i) => keys.findIndex((x) => x.equals(k)) === i);
}

const sign = (payload: string) => createHmac("sha256", secretFor("CLAIM_SECRET")).update(payload).digest("hex");
const signAdmin = (payload: string) => createHmac("sha256", secretFor("ADMIN_SECRET")).update(payload).digest("hex");
export const signCaptcha = (payload: string) => createHmac("sha256", secretFor("CAPTCHA_SECRET")).update(payload).digest("hex");

// Signed claim cookie: proves "this browser scanned this QR" without storing PII.
export function makeClaimToken(codeHash: string): string {
  return `${codeHash}.${sign(codeHash)}`;
}
export function verifyClaimToken(token: string | undefined, codeHash: string): boolean {
  if (!token) return false;
  const [h, sig] = token.split(".");
  if (h !== codeHash || !sig) return false;
  const expected = sign(codeHash);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function makeAdminToken(sessionVersion = 1): string {
  const exp = String(Date.now() + 1000 * 60 * 60 * 12); // 12h
  const payload = `${exp}.${sessionVersion}`;
  return `${payload}.${signAdmin(`admin:${payload}`)}`;
}
/** Signature + expiry check. Returns the token's session version
 *  (0 for legacy pre-versioning tokens), or null when invalid. */
export function adminTokenVersion(token: string | undefined): number | null {
  if (!token) return null;
  const cut = token.lastIndexOf(".");
  if (cut < 1) return null;
  const payload = token.slice(0, cut);
  const sig = token.slice(cut + 1);
  const parts = payload.split(".");
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Date.now()) return null;
  const version = parts.length === 1 ? 0 : Number(parts[1]);
  if (!Number.isInteger(version) || version < 0) return null;
  const expected = signAdmin(`admin:${payload}`);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b) ? version : null;
}
export function verifyAdminToken(token: string | undefined): boolean {
  return adminTokenVersion(token) !== null;
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
