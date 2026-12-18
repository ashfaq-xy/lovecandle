import PolicyPage from "@/components/PolicyPage";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Refunds & Returns", description: "LOVE CANDLE's policy for damaged items, cancellations, replacements and refunds." };

export default function Refunds() {
  return (
    <PolicyPage
      eyebrow="Refunds & Returns"
      title="If something is not right, we make it right."
      lede="Candles are made by hand and travel a long way to reach you. If yours arrives damaged or is not what you ordered, here is what happens next."
      updated="18 December 2026"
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
            "Because candles are personal, fragranced products, we cannot accept returns of candles that have been lit or used, or returns simply for a change of mind. Unused candles in their original packaging may be returned within 7 days of delivery if they arrive in saleable condition — please message us first so we can guide you. Return shipping for change-of-mind returns is borne by the customer.",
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
            "Approved refunds are processed within 5–7 working days. Online payments are refunded to the original payment method; WhatsApp-confirmed orders are refunded by bank transfer or UPI, as you prefer. Any online payment fee charged at checkout is refunded only when the order is cancelled by us or cannot be fulfilled.",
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
