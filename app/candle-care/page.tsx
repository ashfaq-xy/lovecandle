import Link from "next/link";
import PolicyPage from "@/components/PolicyPage";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = {
  title: "Candle Care Guide",
  description: "How to burn, trim, store and enjoy your LOVE CANDLE candle safely — first burn, wick care, moulded and jar candles, and what to do if something goes wrong.",
  alternates: { canonical: "/candle-care" },
  openGraph: { title: "Candle Care Guide — LOVE CANDLE", description: "First burn, wick trimming, safe burning and storage for moulded and jar candles.", url: "/candle-care" },
};

const sections = [
  {
    h: "The first burn matters most",
    body: [
      "On the first burn, let the candle burn long enough for the whole top layer of wax to melt to the edges. For a jar candle this usually takes one to two hours; for a small moulded candle, less. A full first melt helps the candle burn evenly afterwards instead of tunnelling down the middle.",
      "After that, burn in sessions of up to three to four hours at a time, and let the wax cool and set fully between burns.",
    ],
  },
  {
    h: "Trim the wick every time",
    body: [
      "Before each burn, trim the wick to about 5 mm (a quarter inch). A long wick makes a tall, flickering flame, soot on the jar and a faster, uneven burn. If the flame smokes or dances, extinguish the candle, let it cool, trim the wick and relight.",
      "If a wick ever drowns in melted wax, extinguish the candle and gently pour off a little wax once it is safe to handle, or message us on WhatsApp and we will help.",
    ],
  },
  {
    h: "Moulded candles need a plate",
    body: [
      "Our sculpted candles — the Peony, Daisy, Mini Rose, Christmas Tree and other moulded shapes — have no container. Always burn them on a heat-proof plate or dish that can catch melting wax, away from table edges, paper and fabric.",
      "Moulded candles are decorative objects as much as candles: many customers keep one unlit for display and burn another. Either way, keep them out of direct sunlight and away from heat so the shape and colour stay true.",
    ],
  },
  {
    h: "Jar candles",
    body: [
      "Place the jar on a flat, heat-safe surface. The glass becomes hot while burning, so do not move a lit jar candle, and let it cool completely before handling. Stop burning when about 1 cm of wax remains at the bottom.",
      "Once the candle is finished, the jar can be washed with warm soapy water and reused for storage or as a small planter.",
    ],
  },
  {
    h: "Burn safely, every time",
    body: [
      "Never leave a burning candle unattended, and keep it away from children, pets, curtains, books and anything that can catch fire. Keep candles out of draughts — a steady flame burns cleaner and lasts longer.",
      "Extinguish with a candle snuffer, or gently cover the flame, rather than blowing it out. Blowing can splash hot wax and leaves a smoky wick.",
    ],
  },
  {
    h: "Storing your candles",
    body: [
      "Store candles in a cool, dry place away from direct sunlight and strong smells. Jar candles keep their fragrance best with the lid on. If a candle gathers dust, wipe it gently with a soft, dry cloth before lighting.",
    ],
  },
  {
    h: "Something not right?",
    body: [
      "If your candle arrives damaged, send us a photo on WhatsApp within 48 hours of delivery and we will replace it or refund you — see our Refunds & Returns page. If a candle burns poorly despite the care above, tell us; handmade candles vary slightly, and we would rather know.",
    ],
  },
];

export default function CandleCare() {
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: "Candle Care Guide",
    description: metadata.description,
    author: { "@type": "Organization", name: "LOVE CANDLE" },
  };
  return (
    <>
      <PolicyPage
        eyebrow="Candle care"
        title="Burn it beautifully."
        lede="A few small habits make a handmade candle last longer, smell better and burn safely — from the first light to the last centimetre of wax."
        updated="25 December 2026"
        sections={sections}
      >
        <section>
          <h2>Ready to light one?</h2>
          <p>
            Browse the <Link href="/shop">Scent Archive</Link>, read our{" "}
            <Link href="/gifting-guide">gifting guide</Link> if the candle is for someone else,
            or check the <Link href="/faq">FAQ</Link> for delivery and ordering answers.
            Already ordered? <Link href="/order-status">Track your order</Link>, and see{" "}
            <Link href="/shipping">shipping</Link> and <Link href="/refunds">refunds &amp; returns</Link>{" "}
            if anything arrives damaged.
          </p>
        </section>
      </PolicyPage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}
