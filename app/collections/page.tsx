import Reveal from "@/components/Reveal";
import FamilyTile from "@/components/home/FamilyTile";
import { activeFamilies } from "@/lib/products";
import "@/styles/product.css";
import "@/styles/home.css";
import { pageMetadata } from "@/lib/seo";
export const metadata = pageMetadata({
  title: "Candle Collections by Scent Family",
  description: "Explore LOVE CANDLE collections by scent family — floral, fresh and clean, woody and warm, sweet and gourmand and romantic soy wax candles for every mood and room.",
  path: "/collections",
});
export default function Collections() {
  return (
    <div className="wrap fade">
      <div className="pg-head"><p className="eyebrow">Collections</p><h1>Scented candle collections</h1><p className="lede">Every hand-poured soy wax candle in the archive belongs to a scent family. Start with the feeling you’re after — floral for soft evenings, fresh for daytime rooms, woody and warm for slow nights.</p></div>
      <Reveal className="fam-grid">{activeFamilies.map((f, i) => <FamilyTile key={f.slug} f={f} i={i} level={2} />)}</Reveal>
    </div>
  );
}
