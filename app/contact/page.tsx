import Link from "next/link";
import { ContactForm } from "@/components/Forms";
import { site } from "@/data/config";
import "@/styles/product.css";
import "@/styles/home.css";
export const metadata = { title: "Contact", description: "Get in touch with LOVE CANDLE on WhatsApp, email or Instagram.", alternates: { canonical: "/contact" }, openGraph: { title: "Contact — LOVE CANDLE", description: "Get in touch with LOVE CANDLE on WhatsApp, email or Instagram.", url: "/contact" } };
export default function Contact() {
  return (
    <div className="wrap fade">
      <div className="pg-head"><p className="eyebrow">Contact</p><h1>Say hello.</h1><p className="lede">Questions about a scent, an order or a gift? Write to us and we’ll reply on WhatsApp.</p></div>
      <div className="two" style={{ alignItems: "start" }}>
        <ContactForm />
        <div>
          <h2 style={{ fontSize: "2rem" }}>Reach us</h2>
          <dl className="contact">
            <dt>Email</dt><dd><a href={`mailto:${site.email}`}>{site.email}</a></dd>
            <dt>WhatsApp</dt><dd><a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noopener noreferrer">+91 {site.whatsapp.slice(2, 7)} {site.whatsapp.slice(7)}</a></dd>
            <dt>Instagram</dt><dd><a href={site.instagram} target="_blank" rel="noopener noreferrer">Follow us</a></dd>
            <dt>Studio</dt><dd>{site.address}</dd>
            <dt>GSTIN</dt><dd>{site.gstin}</dd>
          </dl>
          <p className="note">
            Ordering, delivery or refund questions? Our <Link href="/faq">FAQ</Link>, <Link href="/shipping">Shipping &amp; Delivery</Link> and <Link href="/refunds">Refunds &amp; Returns</Link> pages
            cover the details. For bulk, wedding and corporate gifting enquiries, the form or WhatsApp is the fastest way to reach us.
          </p>
        </div>
      </div>
    </div>
  );
}
