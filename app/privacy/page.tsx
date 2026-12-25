import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Privacy Policy", description: "How LOVE CANDLE collects, uses and protects your personal information.", alternates: { canonical: "/privacy" }, openGraph: { title: "Privacy Policy — LOVE CANDLE", description: "How LOVE CANDLE collects, uses and protects your personal information.", url: "/privacy" } };

export default function Privacy() {
  return (
    <PolicyPage
      eyebrow="Privacy Policy"
      title="Your information stays yours."
      lede="We collect only what we need to make, deliver and support your order — and we never sell it."
      updated="25 December 2026"
      sections={[
        {
          h: "What we collect",
          body: [
            "When you place an order — online or on WhatsApp — we collect the recipient name, mobile number, delivery address, PIN code and any gift note you add, and we save the order on our system before you are sent to WhatsApp or to payment. When you use a parcel reward card, we record the card code and the mobile number you choose to share, so we can issue your coupon. We do not collect or store your card, UPI or bank details — payments are processed securely by our payment partner, Razorpay.",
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
            "Delivery details for every order are confirmed with you on WhatsApp, so your order details pass through WhatsApp's platform under its own privacy terms. Please avoid sharing sensitive financial information in chat — payment is completed only through the secure payment page or a payment method we confirm with you.",
          ],
        },
        {
          h: "Who we share it with",
          body: [
            "We share only the details needed with our delivery partners (name, address, phone number for delivery) and our payment partner Razorpay (order amount, and the name and mobile number entered at checkout, for payment processing and receipts). Your delivery address and PIN code are stored in our order records and shared with you and our delivery partners, not added to payment-gateway order notes. To check that a PIN code exists and show its area, the PIN code you type at checkout is looked up with India Post's public PIN-code data service; no name or address is sent with that lookup. We never sell, rent or trade your personal information to anyone.",
          ],
        },
        {
          h: "Cookies and analytics",
          body: [
            "This website uses the minimal browser storage needed for your shopping bag, wishlist and reward coupons to work. We also use PostHog, a privacy-focused analytics service, to understand how visitors use the site — for example which pages are viewed, which products attract interest, and where visitors drop off before ordering. PostHog records anonymous usage events such as page views and clicks, together with general device and browser information; it does not record your screen, and we do not use it to identify you or to build advertising profiles. We use this information only to improve the website and our product range, and we do not sell it. If you prefer not to be included, you can block analytics cookies in your browser settings, use a private browsing window, or write to us and we will help you opt out.",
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
