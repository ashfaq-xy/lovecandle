import "server-only";
import { cookies } from "next/headers";
import { verifyAdminToken } from "./crypto";

export const ADMIN_COOKIE = "lc_admin";
export const claimCookieName = (hash: string) => `lcr_${hash.slice(0, 10)}`;

export function isAdmin(): boolean {
  return verifyAdminToken(cookies().get(ADMIN_COOKIE)?.value);
}
