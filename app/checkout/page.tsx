import CheckoutClient from "./CheckoutClient";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = {
  title: "Checkout",
  description: "Complete your LOVE CANDLE order — delivery details, coupon and secure online payment or WhatsApp order.",
  alternates: { canonical: "/checkout" },
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
