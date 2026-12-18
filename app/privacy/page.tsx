import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Privacy Policy", description: "How LOVE CANDLE collects, uses and protects your personal information." };

export default function Privacy() {
  return (
    <PolicyPage
      eyebrow="Privacy Policy"
      title="Your information stays yours."
      lede="We collect only what we need to make, deliver and support your order — and we never sell it."
      updated="18 December 2026"
      sections={[
        {
          h: "What we collect",
          body: [
            "When you place an order or contact us, we may collect your name, phone number, email address and delivery address. When you use a parcel reward card, we record the card code and the mobile number you choose to share, so we can issue your coupon. We do not collect or store your card, UPI or bank details — payments are processed securely by our payment partner, Razorpay.",
          ],
        },
        {
          h: "How we use it",
          body: [
            "Your information is used to confirm and deliver your order, share tracking updates, respond to your messages, issue reward coupons, and meet our tax and accounting obligations (including GST invoicing). We may occasionally share new scent or gifting updates on WhatsApp or email; you can ask us to stop at any time.",
          ],
        },
        {
          h: "WhatsApp and email",
          body: [
            "Orders on this website are confirmed on WhatsApp, so your order details pass through WhatsApp's platform under its own privacy terms. Please avoid sharing sensitive financial information in chat — payment is completed only through the secure payment page or a payment method we confirm with you.",
          ],
        },
        {
          h: "Who we share it with",
          body: [
            "We share only the details needed with our delivery partners (name, address, phone number for delivery) and our payment partner (order amount and contact details for payment processing). We never sell, rent or trade your personal information to anyone.",
          ],
        },
        {
          h: "Cookies",
          body: [
            "This website uses only the minimal browser storage needed for your shopping bag, wishlist and reward coupons to work. We do not use advertising trackers.",
          ],
        },
        {
          h: "How long we keep it",
          body: [
            "Order records are kept for as long as required for tax, accounting and customer-support purposes. Reward-card records are kept so coupons can be verified and honoured.",
          ],
        },
        {
          h: "Your choices",
          body: [
            `You can ask us at any time to correct your details, stop marketing messages, or delete your personal information (subject to records we must keep by law). Write to ${site.email} or message us on WhatsApp.`,
          ],
        },
        {
          h: "Grievance contact",
          body: [
            `${site.legalName}, ${site.address}. GSTIN: ${site.gstin}. Email: ${site.email}. We aim to respond to privacy queries within 7 working days.`,
          ],
        },
      ]}
    />
  );
}
