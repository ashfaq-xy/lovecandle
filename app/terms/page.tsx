import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Terms & Conditions", description: "The terms that apply when you shop with LOVE CANDLE." };

export default function Terms() {
  return (
    <PolicyPage
      eyebrow="Terms & Conditions"
      title="The fine print, kept simple."
      lede="By ordering from LOVE CANDLE, you agree to the terms below. They are written to be fair to you and to us."
      updated="18 December 2026"
      sections={[
        {
          h: "Who we are",
          body: [
            `${site.legalName} is a scented-candle brand based in Delhi, India. Registered address: ${site.address}. GSTIN: ${site.gstin}. You can reach us on WhatsApp at +${site.whatsapp} or by email at ${site.email}.`,
          ],
        },
        {
          h: "Products and pricing",
          body: [
            "All prices on this website are in Indian Rupees (INR) and are inclusive of GST. A GST invoice is available on request. Because every candle is handmade, slight variations in colour, shape and finish from the photographs are natural. Weights and burn times are approximate.",
            "We may update prices and product availability at any time; the price confirmed with you at order confirmation is the price you pay.",
          ],
        },
        {
          h: "Orders",
          body: [
            "Adding a candle to your bag does not reserve it. Your order is confirmed only when we confirm it with you on WhatsApp (or when an online payment is successfully completed). We may decline or cancel an order if an item is unavailable or an address cannot be served; any amount paid will be refunded in full.",
          ],
        },
        {
          h: "Payments",
          body: [
            "You may pay online through our secure payment partner, Razorpay, or as confirmed with us on WhatsApp. Online payments carry a 2% payment fee, shown clearly at checkout before you pay; there is no payment fee on WhatsApp-confirmed orders paid by other means. Please never share card details, PINs or one-time codes with anyone claiming to represent us.",
          ],
        },
        {
          h: "Reward coupons",
          body: [
            "Parcel reward cards carry a one-time coupon (₹100 off on orders of ₹499 or more, valid for 30 days from claim) unless stated otherwise on the card. One coupon may be used per order; coupons cannot be exchanged for cash and cannot be combined with other offers unless we say so.",
          ],
        },
        {
          h: "Delivery",
          body: [
            "Delivery timelines, charges and packaging are described in our Shipping & Delivery policy. Risk in the goods passes to you on delivery; if a parcel arrives damaged, our Refunds & Returns policy applies.",
          ],
        },
        {
          h: "Candle safety",
          body: [
            "Always place candles on a flat, heat-safe surface, trim the wick to about 5 mm before lighting, keep away from curtains, paper, children and pets, and never leave a burning candle unattended. LOVE CANDLE is not liable for damage caused by misuse.",
          ],
        },
        {
          h: "Intellectual property",
          body: [
            "The LOVE CANDLE name, logo, product designs, photographs and website content belong to us and may not be copied or reused commercially without our written permission.",
          ],
        },
        {
          h: "Liability",
          body: [
            "To the extent permitted by law, our liability for any order is limited to the amount you paid for that order. Nothing in these terms limits your rights under Indian consumer law.",
          ],
        },
        {
          h: "Governing law",
          body: [
            "These terms are governed by the laws of India, and any disputes will be subject to the jurisdiction of the courts of Delhi.",
          ],
        },
      ]}
    />
  );
}
