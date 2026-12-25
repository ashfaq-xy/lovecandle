import Image from "next/image";
import Link from "next/link";
import { site } from "@/data/config";
import { activeFamilies } from "@/lib/products";
import CookieSettingsButton from "./CookieSettingsButton";
import type { LegalSettings } from "@/lib/legal-settings";

export default function Footer({ legal }: { legal?: LegalSettings }) {
  return (
    <footer className="ftr" data-header="dark">
      <div className="wrap ftr-in">
        <div className="ftr-brand">
          <Image src="/brand/wordmark.webp" alt="LOVE CANDLE — light of love" width={640} height={259} sizes="240px" className="ftr-logo" />
          <p>Scented candles and thoughtful gifting. Light of love.</p>
        </div>
        <nav aria-label="Explore" className="ftr-col">
          <h2>Explore</h2>
          <ul>
            <li><Link href="/shop">The Scent Archive</Link></li>
            <li><Link href="/collections">Collections</Link></li>
            <li><Link href="/gifting">Gifting</Link></li>
            <li><Link href="/gifting-guide">Gifting guide</Link></li>
            <li><Link href="/candle-care">Candle care</Link></li>
            <li><Link href="/guides">Candle guides</Link></li>
            <li><Link href="/our-story">Our Story</Link></li>
            <li><Link href="/wishlist">Wishlist</Link></li>
          </ul>
        </nav>
        <nav aria-label="Scent families" className="ftr-col">
          <h2>Scent families</h2>
          <ul>{activeFamilies.map(f => <li key={f.slug}><Link href={`/shop?cat=${encodeURIComponent(f.name)}`}>{f.name}</Link></li>)}</ul>
        </nav>
        <nav aria-label="Help" className="ftr-col">
          <h2>Help</h2>
          <ul>
            <li><Link href="/faq">FAQ</Link></li>
            <li><Link href="/shipping">Shipping &amp; Delivery</Link></li>
            <li><Link href="/refunds">Refunds &amp; Returns</Link></li>
            <li><Link href="/privacy">Privacy Policy</Link></li>
            <li><Link href="/terms">Terms &amp; Conditions</Link></li>
            <li><Link href="/order-status">Track your order</Link></li>
            <li><Link href="/accessibility">Accessibility</Link></li>
            <li><Link href="/site-map">Site map</Link></li>
            <li><CookieSettingsButton className="ftr-cookie-btn" /></li>
          </ul>
        </nav>
        <div className="ftr-col">
          <h2>Get in touch</h2>
          <ul>
            <li><Link href="/contact">Contact</Link></li>
            <li><a href={`mailto:${site.email}`}>{site.email}</a></li>
            <li><a href={site.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></li>
            <li><a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
          </ul>
        </div>
      </div>
      <div className="wrap ftr-base">
        <span>© {new Date().getFullYear()} {legal?.legalName || site.legalName} · GSTIN {site.gstin}</span>
        {legal?.grievanceOfficerName && (
          <span>
            Grievance Officer: {legal.grievanceOfficerName}
            {legal.grievanceOfficerDesignation ? ` (${legal.grievanceOfficerDesignation})` : ""}
            {legal.grievanceOfficerContact ? ` — ${legal.grievanceOfficerContact}` : ""}
          </span>
        )}
        {legal?.countryOfOrigin && <span>Country of origin: {legal.countryOfOrigin}</span>}
        <span>{site.address}</span>
        <span>All prices include GST. Delivery details are confirmed on WhatsApp before dispatch.</span>
      </div>
    </footer>
  );
}
