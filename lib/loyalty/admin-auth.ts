import "server-only";
import { cookies } from "next/headers";
import { verifyAdminToken } from "./crypto";

export const ADMIN_COOKIE = "lc_admin";
export const claimCookieName = (hash: string) => `lcr_${hash.slice(0, 10)}`;

export async function isAdmin(): Promise<boolean> {
  return verifyAdminToken((await cookies()).get(ADMIN_COOKIE)?.value);
}
