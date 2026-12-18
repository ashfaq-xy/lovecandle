import RewardClient from "./RewardClient";
import "@/styles/loyalty.css";

export const metadata = { title: "Aapka reward", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function RewardPage({ params }: { params: { code: string } }) {
  return (
    <div className="rwd fade">
      <RewardClient code={decodeURIComponent(params.code || "")} />
    </div>
  );
}
