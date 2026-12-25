import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Refunds and Returns",
  description: "LOVE CANDLE's policy for damaged candles, cancellations, replacements and refunds — send a photo within 48 hours of delivery and we will make it right.",
  path: "/refunds",
});

export default function Refunds() {
  return (
    <PolicyPage
      contactEmail={site.supportEmail}
      eyebrow="Refunds & Returns"
      title="If something is not right, we make it right."
      lede="Candles are made by hand and travel a long way to reach you. If yours arrives damaged or is not what you ordered, here is what happens next."
      updated="25 December 2026"
      sections={[
        {
          h: "Damaged or defective items",
          body: [
            "If your candle arrives broken, melted out of shape, or with a manufacturing defect, send us a clear photo of the item and its packaging on WhatsApp within 48 hours of delivery. We will send a replacement at no extra cost, or refund the item's amount — your choice.",
          ],
        },
        {
          h: "Wrong item received",
          body: [
            "If we have sent you the wrong candle, tell us on WhatsApp within 48 hours of delivery with a photo. We will arrange a replacement and cover the return of the wrong item.",
          ],
        },
        {
          h: "Cancellations",
          body: [
            "You can cancel your order any time before it is dispatched, for a full refund. Once a parcel has been dispatched, it cannot be cancelled; if you no longer wish to receive it, please contact us and we will do our best to help.",
          ],
        },
        {
          h: "Returns",
          body: [
            "Candles that have been lit or used cannot be returned, as they are personal, fragranced products. If you change your mind, unused candles in their original packaging may be returned within 24 hours of delivery, provided they reach us in saleable condition — please message us first so we can guide you. Return shipping for change-of-mind returns is borne by the customer.",
          ],
        },
        {
          h: "Handmade variations",
          body: [
            "Each candle is made and finished by hand, so slight variations in colour, texture and finish are natural and are not defects. Fragrance strength can also feel different in different room sizes and seasons.",
          ],
        },
        {
          h: "How refunds are paid",
          body: [
            "Approved refunds are processed within 5–7 working days. Online payments are refunded to the original payment method; WhatsApp-confirmed orders are refunded by bank transfer or UPI, as you prefer.",
          ],
        },
        {
          h: "Coupon orders",
          body: [
            "If you used a LOVE coupon on an order that is fully refunded, the coupon amount is not refunded in cash; where possible, we will issue a fresh coupon so you do not lose your reward.",
          ],
        },
      ]}
    />
  );
}
