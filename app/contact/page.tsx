import Link from "next/link";
import { ContactForm } from "@/components/Forms";
import { site } from "@/data/config";
import { getLegalSettings } from "@/lib/legal-settings";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({
  title: "Contact Us — Candle Orders and Support",
  description: "Get in touch with LOVE CANDLE on WhatsApp, email or Instagram for candle orders, gifting help and support. We reply personally.",
  path: "/contact",
});
export default async function Contact() {
  const legal = await getLegalSettings();
  return (
    <div className="wrap fade">
      <div className="pg-head"><p className="eyebrow">Contact</p><h1>Say hello.</h1><p className="lede">Questions about a scent, an order or a gift? Message us on WhatsApp — we reply as quickly as we can.</p></div>
      <div className="two" style={{ alignItems: "start" }}>
        <ContactForm />
        <div>
          <h2 style={{ fontSize: "2rem" }}>Reach us</h2>
          <dl className="contact">
            <dt>Email</dt><dd><a href={`mailto:${site.email}`}>{site.email}</a></dd>
            <dt>Support</dt><dd><a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a> — returns, refunds and complaints</dd>
            <dt>WhatsApp</dt><dd><a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noopener noreferrer">+91 {site.whatsapp.slice(2, 7)} {site.whatsapp.slice(7)}</a></dd>
            <dt>Instagram</dt><dd><a href={site.instagram} target="_blank" rel="noopener noreferrer">Follow us</a></dd>
            <dt>Studio</dt><dd>{site.address}</dd>
            <dt>GSTIN</dt><dd>{site.gstin}</dd>
            {legal.legalName && <><dt>Legal name</dt><dd>{legal.legalName}</dd></>}
            {(legal.grievanceOfficerName || legal.grievanceOfficerContact) && (
              <><dt>Grievance contact</dt><dd>
                {legal.grievanceOfficerName}
                {legal.grievanceOfficerDesignation ? ` (${legal.grievanceOfficerDesignation})` : ""}
                {legal.grievanceOfficerName && legal.grievanceOfficerContact ? " — " : ""}
                {legal.grievanceOfficerContact}
              </dd></>
            )}
            {legal.nodalContact && <><dt>Nodal contact</dt><dd>{legal.nodalContact}</dd></>}
          </dl>
          <p className="note">
            Sending a complaint through the form gives you a ticket number. We acknowledge
            complaints within 48 hours and aim to redress them within one month.
          </p>
          <p className="note">
            Ordering, delivery or refund questions? Our <Link href="/faq">FAQ</Link>, <Link href="/shipping">Shipping &amp; Delivery</Link> and <Link href="/refunds">Refunds &amp; Returns</Link> pages
            cover the details. For bulk, wedding and corporate gifting enquiries, the form or WhatsApp is the fastest way to reach us.
          </p>
        </div>
      </div>
    </div>
  );
}
