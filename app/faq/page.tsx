import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Candle Orders FAQ — Delivery, Payment and Gifting",
  description: "Answers about ordering scented candles from LOVE CANDLE: delivery across India, payments, gift notes, returns and candle care.",
  path: "/faq",
});

const sections = [
        {
          h: "How do I place an order?",
          body: [
            "Add your candles to the bag, then either pay securely online or order on WhatsApp. Online payments are recorded immediately and we confirm your delivery details with you on WhatsApp before dispatch. WhatsApp orders are confirmed personally with availability, total and delivery timeline.",
          ],
        },
        {
          h: "How long will delivery take?",
          body: [
            "Orders are dispatched within 1–2 working days of confirmation, and delivery typically takes 3–7 working days after that, depending on your city — so please allow 4–9 working days in total from confirmation to your door. Your exact timeline is shared at confirmation, along with tracking once dispatched. See our Shipping & Delivery policy for details.",
          ],
        },
        {
          h: "What are the delivery charges?",
          body: [
            "Online orders need a minimum of ₹299. Delivery is a flat ₹100 per order, and it is free on orders above ₹999 — shown at checkout before you pay, so the total you see is the total you pay. All product prices include GST, and there is no extra fee for paying online.",
          ],
        },
        {
          h: "How do I track my order?",
          body: [
            "Use the Track your order page with your order number (for example LC-1A2B3C4D) and the mobile number used for the order. You will see your order status, items and total there, and a tracking link once your parcel is dispatched. You can also download your invoice from the same page.",
          ],
        },
        {
          h: "Can I choose a different scent for a candle?",
          body: [
            "Yes — scent customisation is available for an extra charge that depends on the size of the candle. Message us on WhatsApp before ordering and we will confirm the options and the exact price for your candle.",
          ],
        },
        {
          h: "Can I add a gift note or gift wrap?",
          body: [
            "Yes — add a short gift note at checkout and we will include it with the parcel. If gift wrap is offered at checkout, you can add it there and its price is shown before you pay. Our gifting guide has occasion ideas if you are choosing a gift.",
          ],
        },
        {
          h: "How do reviews work?",
          body: [
            "After your order, you can review a candle from its product page using your order number and mobile number. Reviews are checked against real orders and approved by us before they appear, so every rating you see is from a verified customer.",
          ],
        },
        {
          h: "Do prices include GST? Can I get a GST invoice?",
          body: [
            "Yes — every price on this website is inclusive of GST (5% on candles, HSN 3406). Your GST invoice is available to download from the thank-you page after payment and any time from the Track your order page.",
          ],
        },
        {
          h: "Is there any extra fee for paying online?",
          body: [
            "No. We bear the payment gateway charges ourselves, so there is no extra fee for paying online. The amount you pay online covers your candles and any delivery charge shown at checkout; if no delivery charge is shown, it is confirmed with you on WhatsApp before dispatch.",
          ],
        },
        {
          h: "How does the parcel reward card work?",
          body: [
            "Every parcel carries a thank-you card with a QR code. Scan it (or enter the card code on our shop page) to claim ₹100 off your next order of ₹499 or more. Coupons are valid for 30 days from the day you claim them, one per order.",
          ],
        },
        {
          h: "Can I order candles for weddings, events or bulk gifting?",
          body: [
            "Yes — we love bulk and event orders, including wedding favours and corporate gifting. Message us on WhatsApp with your quantity and date, and we will help you choose scents and plan timelines. The earlier you tell us, the better we can plan.",
          ],
        },
        {
          h: "What if my candle arrives damaged?",
          body: [
            "Send us a photo on WhatsApp within 48 hours of delivery and we will replace it or refund you. See our Refunds & Returns policy for the full details.",
          ],
        },
        {
          h: "How do I get the best burn from my candle?",
          body: [
            "Let the first burn melt the whole top layer of wax, trim the wick to about 5 mm before every burn, and keep the candle on a heat-safe surface away from draughts. Never leave a burning candle unattended. Burn times on product pages are approximate and vary with room conditions.",
          ],
        },
        {
          h: "Are your candles handmade?",
          body: [
            "Yes. Every LOVE CANDLE candle is made in small batches in Delhi — wax blended, fragrance measured and each piece finished by hand. Slight variations in colour and finish are part of their handmade character.",
          ],
        },
];

export default function Faq() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: sections.map((s) => ({
      "@type": "Question",
      name: s.h,
      acceptedAnswer: { "@type": "Answer", text: s.body.join(" ") },
    })),
  };
  return (
    <>
      <PolicyPage
      contactEmail={site.supportEmail}
        eyebrow="Frequently asked questions"
        title="Good questions, answered."
        lede="Everything customers usually ask us before their first order. Anything else — just message us on WhatsApp."
        updated="25 December 2026"
        sections={sections}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}
