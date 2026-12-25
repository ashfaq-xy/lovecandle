import type { Metadata } from "next";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import CustomersSection from "../CustomersSection";

export const metadata: Metadata = {
  title: { absolute: "Customers — Admin — Love Candle" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// The admin layout already gates every section behind the login + 2FA
// session; this check is a second lock so the section never renders
// for a signed-out visitor.
export default async function Page() {
  if (!(await isAdmin())) return null;
  return <CustomersSection />;
}
