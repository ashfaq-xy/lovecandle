import { isAdmin } from "@/lib/loyalty/admin-auth";
import { LoginForm, Dashboard } from "./AdminClient";
import "@/styles/loyalty.css";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminPage() {
  const authed = isAdmin();
  return (
    <div className="adm fade">
      <p className="eyebrow">LOVE CANDLE</p>
      <h1>LOVE CANDLE Admin</h1>
      {authed ? <Dashboard /> : <><p className="lede" style={{ marginBottom: 8 }}>Sign in to manage prices, create cards and check coupons.</p><LoginForm /></>}
    </div>
  );
}
