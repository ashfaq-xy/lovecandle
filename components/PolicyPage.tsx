import Link from "next/link";
import { site } from "@/data/config";

export type PolicySection = { h: string; body: string[] };

export default function PolicyPage({ eyebrow, title, lede, sections, updated, children, contactEmail }: {
  eyebrow: string;
  title: string;
  lede: string;
  sections: PolicySection[];
  updated: string;
  children?: React.ReactNode;
  contactEmail?: string; // defaults to the public brand email
}) {
  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
      </div>
      <div className="policy">
        {sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.body.map((p, i) => <p key={i}>{p}</p>)}
          </section>
        ))}
        {children}
        <section>
          <h2>Questions?</h2>
          <p>
            Write to us on <a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp</a> or
            email <a href={`mailto:${contactEmail || site.email}`}>{contactEmail || site.email}</a> and we will be happy to help.
          </p>
          <p className="policy-updated">Last updated: {updated}</p>
          <p><Link href="/shop" className="btn btn-sm">Back to the Scent Archive</Link></p>
        </section>
      </div>
    </div>
  );
}
