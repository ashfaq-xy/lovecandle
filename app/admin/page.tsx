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
      <h1>QR Loyalty Admin</h1>
      {authed ? <Dashboard /> : <><p className="lede" style={{ marginBottom: 8 }}>Cards banane aur coupon check karne ke liye sign in karo.</p><LoginForm /></>}
    </div>
  );
}
