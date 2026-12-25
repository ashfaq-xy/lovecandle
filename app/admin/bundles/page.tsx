import type { Metadata } from "next";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import Section from "../BundlesSection";

export const metadata: Metadata = {
  title: { absolute: "Bundles & waitlist — Admin — Love Candle" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!(await isAdmin())) return null;
  return <Section />;
}
