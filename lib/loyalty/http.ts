import "server-only";
import { NextResponse } from "next/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const bad = (message: string, status = 400) => json({ ok: false, message }, status);

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

// Small in-memory rate limiter (per server instance; fine for this scale).
type Bucket = { hits: number[]; fails: number[] };
const buckets = new Map<string, Bucket>();
const WINDOW = 15 * 60 * 1000;

function bucket(key: string): Bucket {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) { b = { hits: [], fails: [] }; buckets.set(key, b); }
  b.hits = b.hits.filter((t) => now - t < WINDOW);
  b.fails = b.fails.filter((t) => now - t < WINDOW);
  return b;
}

/** Returns true when the caller should be blocked. */
export function rateLimited(key: string, maxHits = 30, maxFails = 8): boolean {
  const b = bucket(key);
  return b.hits.length >= maxHits || b.fails.length >= maxFails;
}
export function recordHit(key: string) { bucket(key).hits.push(Date.now()); }
export function recordFail(key: string) { bucket(key).fails.push(Date.now()); }
/** Forget recorded failures (e.g. after a successful admin login). */
export function clearFails(key: string) { bucket(key).fails = []; }

export const validCodeFormat = (code: unknown): code is string =>
  typeof code === "string" && /^[A-Za-z0-9-]{6,24}$/.test(code.trim());

export const validPhone = (phone: unknown): phone is string =>
  typeof phone === "string" && /^(\+91)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, ""));
