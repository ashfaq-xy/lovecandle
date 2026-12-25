import RewardClient from "./RewardClient";
import "@/styles/loyalty.css";

export const metadata = { title: "Your reward", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function RewardPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <div className="rwd fade">
      <RewardClient code={decodeURIComponent(code || "")} />
    </div>
  );
}
