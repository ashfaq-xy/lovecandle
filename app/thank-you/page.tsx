import ThankYouClient from "./ThankYouClient";
import "@/styles/product.css";

export const metadata = {
  title: "Thank you",
  description: "Thank you for your LOVE CANDLE order. Confirm your order and delivery details with us on WhatsApp.",
  robots: { index: false, follow: false },
};

export default function ThankYou() {
  return <ThankYouClient />;
}
