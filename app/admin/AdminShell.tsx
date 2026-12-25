"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products", label: "Prices & stock" },
  { href: "/admin/cards", label: "Cards" },
  { href: "/admin/coupons", label: "Coupons" },
  { href: "/admin/customers", label: "Customers" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/analytics", label: "Analytics & exports" },
  { href: "/admin/bundles", label: "Bundles & waitlist" },
  { href: "/admin/launch", label: "Launch checklist" },
  { href: "/admin/seo", label: "SEO" },
  { href: "/admin/settings", label: "Settings" },
] as const;

function titleFor(pathname: string) {
  const match = [...NAV].reverse().find((item) =>
    item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href));
  return match?.label ?? "Overview";
}

export default function AdminShell({ children, weakPassword }: { children: React.ReactNode; weakPassword: boolean }) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const signOut = async () => {
    await fetch("/api/admin/login", { method: "DELETE", signal: AbortSignal.timeout(10_000) });
    router.push("/admin");
    router.refresh();
  };

  const nav = (
    <nav className="adm-nav" aria-label="Admin sections">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} className={active ? "adm-nav-link on" : "adm-nav-link"}
            aria-current={active ? "page" : undefined}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="adm-shell">
      <a href="#adm-main" className="skip">Skip to content</a>
      <aside className="adm-sidebar">
        <p className="adm-brand">Love Candle</p>
        <p className="adm-brand-sub">Admin</p>
        {nav}
      </aside>

      {menuOpen && <button type="button" className="adm-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <aside className={menuOpen ? "adm-drawer open" : "adm-drawer"} aria-hidden={!menuOpen}>
        <div className="adm-drawer-head">
          <div>
            <p className="adm-brand">Love Candle</p>
            <p className="adm-brand-sub">Admin</p>
          </div>
          <button type="button" className="adm-icon-btn" aria-label="Close menu" onClick={() => setMenuOpen(false)}>×</button>
        </div>
        {nav}
      </aside>

      <div className="adm-body">
        <header className="adm-topbar">
          <button type="button" className="adm-icon-btn adm-menu-btn" aria-label="Open menu"
            aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <span aria-hidden="true">☰</span>
          </button>
          <h1 className="adm-title">{titleFor(pathname)}</h1>
          <div className="adm-top-actions">
            <Link href="/" className="adm-top-link">View shop</Link>
            <button type="button" className="adm-top-link" onClick={signOut}>Sign out</button>
          </div>
        </header>
        <main id="adm-main" className="adm-main">
          {weakPassword && (
            <p role="alert" className="adm-weak">
              Security note: the admin password is shorter than 12 characters. Please set a longer
              passphrase (12+ characters, not used anywhere else) in the hosting settings.
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
