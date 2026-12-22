import { isAdmin } from "@/lib/loyalty/admin-auth";
import { LoginForm, Dashboard } from "./AdminClient";
import "@/styles/loyalty.css";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminPage() {
  const authed = isAdmin();
  // Length only — the password value is never read or logged. A short
  // admin password is the one real weakness of a password-only login,
  // so warn the signed-in admin (never lock them out over it).
  const weakPassword = authed && (process.env.ADMIN_PASSWORD?.length ?? 0) < 12;
  if (weakPassword) console.warn("[admin] ADMIN_PASSWORD is shorter than 12 characters; please set a stronger one.");
  return (
    <div className={authed ? "adm fade" : "adm adm-login fade"}>
      <p className="eyebrow">Love Candle</p>
      <h1>Love Candle Admin</h1>
      {weakPassword && (
        <p role="alert" style={{ border: "1px solid #b45309", background: "#fffbeb", color: "#92400e", padding: "10px 14px", borderRadius: 8, marginBottom: 16 }}>
          Security note: the admin password is shorter than 12 characters. Please set a longer
          passphrase (12+ characters, not used anywhere else) in the hosting settings.
        </p>
      )}
      {authed ? <Dashboard /> : <><p className="lede" style={{ marginBottom: 8 }}>Sign in to manage prices, create cards and check coupons.</p><LoginForm /></>}
    </div>
  );
}
