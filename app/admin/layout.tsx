import type { Metadata } from "next";
import { isAdmin } from "@/lib/loyalty/admin-auth";
import { LoginForm } from "./AdminClient";
import AdminShell from "./AdminShell";
import "@/styles/loyalty.css";
import "@/styles/admin.css";
import { logWarn } from "@/lib/log";

export const metadata: Metadata = {
  title: { absolute: "Admin — Love Candle" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// Every /admin/* section sits behind this layout. Without a valid admin
// session (password + 2FA at sign-in) the section content is never
// rendered — the login form is shown instead, whatever the URL.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const authed = await isAdmin();
  if (!authed) {
    return (
      <div className="adm adm-login fade">
        <p className="eyebrow">Love Candle</p>
        <h1>Love Candle Admin</h1>
        <p className="lede" style={{ marginBottom: 8 }}>
          Sign in to manage prices, create cards and check coupons.
        </p>
        <LoginForm />
      </div>
    );
  }
  // Length only — the password value is never read or logged. A short
  // admin password is the one real weakness of a password-only login,
  // so warn the signed-in admin (never lock them out over it).
  const weakPassword = (process.env.ADMIN_PASSWORD?.length ?? 0) < 12;
  if (weakPassword) logWarn("[admin] ADMIN_PASSWORD is shorter than 12 characters; please set a stronger one.");
  return <AdminShell weakPassword={weakPassword}>{children}</AdminShell>;
}
