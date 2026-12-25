import Link from "next/link";
import CandleArt from "@/components/CandleArt";
import { Grid } from "@/components/ProductCard";
import { getProducts } from "@/lib/products-server";
import { inStock } from "@/lib/products";
import "@/styles/product.css";

export const metadata = { title: "Page not found" };

export default async function NotFound() {
  const catalogue = await getProducts().catch(() => []);
  const suggestions = catalogue.filter((p) => inStock(p) && p.price != null).slice(0, 4);
  return (
    <div className="wrap wl-empty" style={{ padding: "80px 0" }}>
      <div className="pa"><CandleArt lit={false} /></div>
      <h1 style={{ fontSize: "clamp(2.4rem,5vw,4rem)" }}>This candle has burned out.</h1>
      <p>The page you’re looking for isn’t here. Let’s find you something to light instead.</p>
      <Link href="/shop" className="btn btn-primary">Explore the archive</Link>
      {suggestions.length > 0 && (
        <section aria-labelledby="nf-h" style={{ marginTop: 48, textAlign: "left" }}>
          <h2 id="nf-h">You might like</h2>
          <Grid list={suggestions} />
        </section>
      )}
    </div>
  );
}
