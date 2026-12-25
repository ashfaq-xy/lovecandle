import PolicyPage from "@/components/PolicyPage";
import { site } from "@/data/config";
import { getLegalSettings } from "@/lib/legal-settings";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Terms & Conditions", description: "The terms that apply when you shop with LOVE CANDLE.", alternates: { canonical: "/terms" }, openGraph: { title: "Terms & Conditions — LOVE CANDLE", description: "The terms that apply when you shop with LOVE CANDLE.", url: "/terms" } };

export default async function Terms() {
  const legal = await getLegalSettings();
  return (
    <PolicyPage
      eyebrow="Terms & Conditions"
      title="The fine print, kept simple."
      lede="By ordering from LOVE CANDLE, you agree to the terms below. They are written to be fair to you and to us."
      updated="25 December 2026"
      sections={[
        {
          h: "Who we are",
          body: [
            `${legal.legalName || site.legalName} is a scented-candle brand based in Delhi, India. Registered address: ${site.address}. GSTIN: ${site.gstin}. You can reach us on WhatsApp at +${site.whatsapp} or by email at ${site.email}.`,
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
            "Adding a candle to your bag does not reserve it. An online order is confirmed as soon as your payment succeeds; we then confirm delivery details with you on WhatsApp before dispatch. A WhatsApp order is confirmed when we reply on WhatsApp confirming availability, the total including delivery, and your delivery timeline. We may decline or cancel an order if an item is unavailable or an address cannot be served; any amount paid will be refunded in full.",
          ],
        },
        {
          h: "Payments",
          body: [
            "You may pay online through our secure payment partner, Razorpay, or as confirmed with us on WhatsApp. There is no extra fee for paying online. Where a delivery charge applies it is shown at checkout before you pay; if no delivery charge is shown, online payment is not offered for that order and delivery is confirmed with you on WhatsApp instead. Please never share card details, PINs or one-time codes with anyone claiming to represent us.",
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
    >
      {(legal.grievanceOfficerName || legal.nodalContact) && (
        <section>
          <h2>Grievance redressal</h2>
          <p>
            {legal.grievanceOfficerName && (
              <>Grievance Officer: {legal.grievanceOfficerName}
              {legal.grievanceOfficerDesignation ? ` (${legal.grievanceOfficerDesignation})` : ""}
              {legal.grievanceOfficerContact ? <> — {legal.grievanceOfficerContact}</> : null}. </>
            )}
            {legal.nodalContact && <>Nodal contact: {legal.nodalContact}. </>}
            Complaints sent through our contact form receive a ticket number. We acknowledge
            complaints within 48 hours and aim to redress them within one month.
          </p>
        </section>
      )}
    </PolicyPage>
  );
}
