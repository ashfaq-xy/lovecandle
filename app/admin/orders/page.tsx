import type { Metadata } from "next";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import OrdersSection from "../OrdersSection";

export const metadata: Metadata = {
  title: { absolute: "Orders — Admin — Love Candle" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// The admin layout already gates every section behind the login + 2FA
// session; this check is a second lock so the section never renders
// for a signed-out visitor.
export default async function Page() {
  if (!(await isAdmin())) return null;
  return <OrdersSection />;
}
