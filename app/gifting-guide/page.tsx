import Link from "next/link";
import { getProducts } from "@/lib/products-server";
import { displayName, money } from "@/lib/products";
import { Grid } from "@/components/ProductCard";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = {
  title: "Gifting Guide",
  description: "Choose a LOVE CANDLE gift by occasion and budget — birthday, anniversary, wedding, housewarming and festive candles from ₹15, with gift notes and GST-inclusive prices.",
  alternates: { canonical: "/gifting-guide" },
  openGraph: { title: "Gifting Guide — LOVE CANDLE", description: "Candle gifts by occasion and budget, from small return gifts to the premium Jar Candle.", url: "/gifting-guide" },
};

// Built only from the existing catalogue: real products, real prices,
// the occasions already published on /gifting. No invented scents.
export default async function GiftingGuide() {
  const catalogue = await getProducts();
  const byId = (id: string) => catalogue.find((p) => p.id === id);
  const picks = ["LC-009", "LC-002", "LC-008", "LC-004"]
    .map(byId)
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const priceOf = (id: string) => {
    const p = byId(id);
    return p ? `${displayName(p)} (${money(p.price)})` : "";
  };
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Gifting Guide",
    description: metadata.description,
    author: { "@type": "Organization", name: "LOVE CANDLE" },
  };
  return (
    <div className="wrap fade">
      <div className="pg-head">
        <p className="eyebrow">Gifting guide</p>
        <h1>A candle for every occasion.</h1>
        <p className="lede">
          Every LOVE CANDLE candle can be gifted for any occasion — these are simply the
          starting points our customers reach for most. Prices include GST, and you can add
          a gift note at checkout.
        </p>
      </div>
      <div className="policy">
        <section>
          <h2>Birthdays</h2>
          <p>
            A sculpted flower makes a cheerful birthday gift: the {priceOf("LC-002")} for a
            graceful gesture, or the {priceOf("LC-004")} as a sweet add-on to a card or hamper.
            Browse <Link href="/shop?occasion=Birthday">birthday picks</Link> in the archive.
          </p>
        </section>
        <section>
          <h2>Anniversaries</h2>
          <p>
            Something romantic and small: the {priceOf("LC-005")} is made for gift packing and
            small surprises, while the {priceOf("LC-009")} suits a bigger gesture with its long,
            even burn. See <Link href="/shop?occasion=Anniversary">anniversary picks</Link>.
          </p>
        </section>
        <section>
          <h2>Weddings and return gifts</h2>
          <p>
            Small moulded candles work beautifully as wedding favours and return gifts — the{" "}
            {priceOf("LC-004")} and {priceOf("LC-005")} are our most giftable small pieces.
            Planning quantities for an event? Message us on WhatsApp with your date and we will
            plan timelines with you. See <Link href="/shop?occasion=Wedding">wedding picks</Link>.
          </p>
        </section>
        <section>
          <h2>Housewarmings</h2>
          <p>
            A jar candle is the classic new-home gift: the {priceOf("LC-009")} for the living
            room, or the compact {priceOf("LC-008")} for a desk or bedside table. Browse{" "}
            <Link href="/shop?occasion=Housewarming">housewarming picks</Link>.
          </p>
        </section>
        <section>
          <h2>Festive gifting</h2>
          <p>
            For Christmas and the festive season, the {priceOf("LC-001")}, {priceOf("LC-003")}{" "}
            and {priceOf("LC-006")} are shaped for the occasion. See{" "}
            <Link href="/shop?occasion=Festive">festive picks</Link>.
          </p>
        </section>
        <section>
          <h2>Choosing by budget</h2>
          <p>
            Small gestures start at {money(15)}; most sculpted candles sit between {money(40)}{" "}
            and {money(150)}; the premium {priceOf("LC-009")} is our signature gift. Delivery is
            shown at checkout before you pay, and every parcel carries a thank-you card with a
            reward for the next order.
          </p>
          <p>
            Not sure which to choose? Tell us the occasion on our{" "}
            <Link href="/gifting">gifting page</Link> and we will reply on WhatsApp, or read the{" "}
            <Link href="/candle-care">candle care guide</Link> to include a care tip with your gift.
            Delivery timelines are on the <Link href="/shipping">shipping page</Link>, and you can{" "}
            <Link href="/order-status">track a gift order</Link> with its order number.
          </p>
        </section>
      </div>
      <section className="wrap pp-rel" aria-labelledby="gift-picks-h">
        <div className="pp-rel-h"><h2 id="gift-picks-h">Most gifted</h2></div>
        <Grid list={picks} />
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
