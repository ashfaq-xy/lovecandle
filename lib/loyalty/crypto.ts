import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Unambiguous alphabet (no 0/O/1/I) for codes customers may type by hand.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomCode(len = 12): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export const newQrCode = () => randomCode(12);
export const newCouponCode = () => `LOVE${randomCode(6)}`;

export const hashCode = (code: string) =>
  createHash("sha256").update(code.trim().toUpperCase()).digest("hex");

const secret = () => {
  const s = process.env.CLAIM_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("CLAIM_SECRET is not set");
  return "dev-only-claim-secret-change-me";
};

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("hex");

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

export function makeAdminToken(): string {
  const exp = String(Date.now() + 1000 * 60 * 60 * 12); // 12h
  return `${exp}.${sign(`admin:${exp}`)}`;
}
export function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = sign(`admin:${exp}`);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
