import PolicyPage from "@/components/PolicyPage";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import { site } from "@/data/config";
import { getLegalSettings } from "@/lib/legal-settings";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = { title: "Privacy Policy", description: "How LOVE CANDLE collects, uses and protects your personal information.", alternates: { canonical: "/privacy" }, openGraph: { title: "Privacy Policy — LOVE CANDLE", description: "How LOVE CANDLE collects, uses and protects your personal information.", url: "/privacy" } };

// DPDP Act 2023 privacy notice: itemised data, purpose and example for
// each item, the processors involved, your rights and how to use them.
const ITEMS: Array<[string, string, string]> = [
  ["Recipient name", "To address and deliver your parcel", "The name entered at checkout"],
  ["Mobile number", "Delivery updates, order confirmation on WhatsApp, and order lookup", "The 10-digit number entered at checkout"],
  ["Delivery address and PIN code", "To ship your order and check the PIN code exists", "House, street, area, city, state and PIN code"],
  ["Gift note (optional)", "To include your message with the parcel", "A short birthday message"],
  ["Order details", "To fulfil the order, handle refunds and meet tax obligations", "Candles ordered, coupon used, amount paid, order number"],
  ["Payment reference", "To confirm payment and reconcile refunds; card/UPI details stay with Razorpay", "Razorpay payment ID"],
  ["Email address (optional)", "Newsletter or replies, only where you share it", "The email entered in the newsletter or contact form"],
  ["Parcel-card code and mobile number", "To issue and verify your reward coupon", "The code on your thank-you card"],
  ["Website usage (only with your consent)", "To understand how the shop is used and improve it", "Pages viewed and clicks, via PostHog"],
  ["Bag and wishlist contents", "Kept in your own browser so they are there when you return", "Candles saved on this device"],
];

export default async function Privacy() {
  const legal = await getLegalSettings();
  const dataContact = legal.dataContact || legal.grievanceOfficerContact;
  return (
    <PolicyPage
      eyebrow="Privacy Policy"
      title="Your information stays yours."
      lede="We collect only what we need to make, deliver and support your order — and we never sell it."
      updated="25 December 2026"
      sections={[
        {
          h: "What we collect and why",
          body: [
            "The table below lists each item of personal data we collect, the purpose it is used for, and an example. We do not collect or store your card, UPI or bank details — payments are processed securely by our payment partner, Razorpay.",
          ],
        },
      ]}
    >
      <div className="policy-table-wrap">
        <table className="policy-table">
          <thead>
            <tr><th scope="col">Data</th><th scope="col">Why we need it</th><th scope="col">Example</th></tr>
          </thead>
          <tbody>
            {ITEMS.map(([data, purpose, example]) => (
              <tr key={data}><th scope="row">{data}</th><td>{purpose}</td><td>{example}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <section>
        <h2>Who processes it for us</h2>
        <p>
          We share only the details each service needs: Razorpay (payment processing — order
          amount, name and mobile number entered at checkout), Vercel (website hosting), Neon
          (our order database), PostHog (website analytics, only if you accept analytics
          cookies), India Post&apos;s public PIN-code data service (the PIN code you type at
          checkout, to check it exists and show its area — no name or address is sent), WhatsApp
          (order confirmation and delivery messages), and our delivery partners (name, address
          and phone number for delivery). We never sell, rent or trade your personal information.
        </p>
      </section>
      <section>
        <h2>Consent and how to withdraw it</h2>
        <p>
          Analytics runs only if you tap “Accept analytics” on the cookie banner; rejecting it
          means no analytics is loaded at all. Marketing messages are separate again: the
          optional marketing checkbox at checkout and the newsletter signup are unticked by
          default, and we record your choice with the order or signup. Order and delivery
          updates are not marketing — they are necessary to fulfil your order. You can withdraw
          any consent as easily as you gave it: change your cookie choice any time with{" "}
          <CookieSettingsButton />, or write to {site.email} or message us on WhatsApp to stop
          marketing messages. Withdrawing consent does not affect orders already placed.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          Under the Digital Personal Data Protection Act, 2023 you may ask us for access to the
          personal data we hold about you, correction of inaccurate or incomplete data, and
          erasure of your data (subject to records we must keep by law, such as GST invoices).
          You may also nominate another person to exercise these rights on your behalf if you
          are unable to. To make a request, write to {site.email}
          {dataContact ? <> or contact {dataContact}</> : null} or message us on WhatsApp. We
          reply to privacy requests within 30 days.
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          Order records are kept for as long as required for tax, accounting and
          customer-support purposes. Reward-card records are kept so coupons can be verified
          and honoured. Marketing data is erased when you withdraw consent. Security and audit
          logs are kept for one year.
        </p>
      </section>
      <section>
        <h2>Complaints</h2>
        <p>
          {legal.grievanceOfficerName
            ? <>Our Grievance Officer is {legal.grievanceOfficerName}
              {legal.grievanceOfficerDesignation ? ` (${legal.grievanceOfficerDesignation})` : ""}
              {legal.grievanceOfficerContact ? <> — {legal.grievanceOfficerContact}</> : null}. </>
            : null}
          {legal.legalName || site.legalName}, {site.address}. GSTIN: {site.gstin}. Email:{" "}
          {site.email}. Complaints sent through our contact form receive a ticket number; we
          acknowledge complaints within 48 hours and aim to redress them within one month. If
          you are not satisfied with our response, you may complain to the Data Protection
          Board of India under the DPDP Act.
        </p>
      </section>
    </PolicyPage>
  );
}
