import type { Metadata } from "next";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import ReviewsSection from "../ReviewsSection";

export const metadata: Metadata = {
  title: { absolute: "Reviews — Admin — Love Candle" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function Page() {
  if (!isAdmin()) return null;
  return <ReviewsSection />;
}
