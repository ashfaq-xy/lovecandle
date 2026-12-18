import PolicyPage from "@/components/PolicyPage";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "FAQ", description: "Answers about ordering, delivery, payments, gifting and candle care at LOVE CANDLE." };

export default function Faq() {
  return (
    <PolicyPage
      eyebrow="Frequently asked questions"
      title="Good questions, answered."
      lede="Everything customers usually ask us before their first order. Anything else — just message us on WhatsApp."
      updated="18 December 2026"
      sections={[
        {
          h: "How do I place an order?",
          body: [
            "Add your candles to the bag and tap the WhatsApp order button, or pay online where available. Every order is confirmed personally on WhatsApp with availability, total and delivery timeline before dispatch.",
          ],
        },
        {
          h: "How long will delivery take?",
          body: [
            "Orders are dispatched within 2–3 working days of confirmation, and delivery typically takes 3–7 working days after that, depending on your city. Your exact timeline is shared at confirmation, along with tracking once dispatched. See our Shipping & Delivery policy for details.",
          ],
        },
        {
          h: "What are the delivery charges?",
          body: [
            "Charges depend on your order size and pin code and are confirmed on WhatsApp before dispatch — no surprises later. All product prices include GST.",
          ],
        },
        {
          h: "Do prices include GST? Can I get a GST invoice?",
          body: [
            "Yes — every price on this website is inclusive of GST. If you need a GST invoice for your order, just ask us on WhatsApp and we will share it.",
          ],
        },
        {
          h: "Why is there a 2% fee on online payment?",
          body: [
            "Online payments carry a small processing fee charged by the payment gateway. We show it clearly at checkout as a 2% payment fee so our candle prices stay honest for everyone. Orders confirmed and paid on WhatsApp by other means have no payment fee.",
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
      ]}
    />
  );
}
