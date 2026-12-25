import OrderStatusClient from "./OrderStatusClient";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = {
  title: "Track your order",
  description: "Check your LOVE CANDLE order status with your order number and mobile number.",
  alternates: { canonical: "/order-status" },
  robots: { index: false, follow: false },
};

export default function OrderStatusPage() {
  return <OrderStatusClient />;
}
