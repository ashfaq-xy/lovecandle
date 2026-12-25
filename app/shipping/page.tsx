import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Shipping and Delivery Across India",
  description: "How LOVE CANDLE orders are packed, dispatched and delivered across India — timelines, delivery charges and tracking for your scented candles.",
  path: "/shipping",
});

export default function Shipping() {
  return (
    <PolicyPage
      contactEmail={site.supportEmail}
      eyebrow="Shipping & Delivery"
      title="From our studio to your door."
      lede="Every candle is made in small batches in Delhi and packed by hand, so it reaches you exactly as it left us."
      updated="25 December 2026"
      sections={[
        {
          h: "Order confirmation",
          body: [
            "An online order is confirmed as soon as your payment succeeds; we then confirm your delivery details with you on WhatsApp before dispatch. A WhatsApp order is confirmed when we reply confirming availability, the total amount including delivery charges, and your delivery timeline — before anything is dispatched.",
          ],
        },
        {
          h: "Dispatch time",
          body: [
            "Confirmed orders are dispatched within 1–2 working days. Most candles are made ready in advance; if yours needs to be poured to order, we will tell you at confirmation. Candles ordered in larger quantities, or for weddings and events, may take a little longer; we will always tell you the expected dispatch date at confirmation.",
          ],
        },
        {
          h: "Delivery time",
          body: [
            "Delivery typically takes 3–7 working days after dispatch, depending on your city. Metro cities are usually faster; remote pin codes can take a little longer. The exact estimate for your address is shared on WhatsApp when your order is confirmed.",
          ],
        },
        {
          h: "Delivery charges",
          body: [
            "Online orders need a minimum of ₹299. Delivery is a flat ₹100 per order and free on orders above ₹999, shown at checkout before you pay — there are no surprise charges later. All product prices on this website are inclusive of GST.",
          ],
        },
        {
          h: "Tracking",
          body: [
            "Once your parcel is dispatched, we share the courier tracking details with you on WhatsApp so you can follow it to your door.",
          ],
        },
        {
          h: "Packaging",
          body: [
            "Candles are fragile, so every order is packed with protective cushioning and a sturdy outer box. Each parcel also carries a thank-you card with a surprise inside — keep it safe.",
          ],
        },
        {
          h: "Address and delays",
          body: [
            "Please double-check your delivery address and phone number at confirmation; we cannot redirect a parcel once it has been dispatched. Courier delays caused by weather, festivals or local restrictions are rare, but if your parcel is delayed we will keep you updated on WhatsApp.",
          ],
        },
        {
          h: "Damaged parcels",
          body: [
            `If your candle arrives damaged, send us a photo of the parcel and the candle on WhatsApp within 48 hours of delivery. We will replace it or refund you — see our Refunds & Returns policy. ${site.legalName}, ${site.address}. GSTIN: ${site.gstin}.`,
          ],
        },
      ]}
    />
  );
}
