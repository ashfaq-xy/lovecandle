// Round 5 (SEO) guide content. Generic, truthful guidance only: no
// fragrance is claimed for any LOVE CANDLE product here, and prices are
// read from the live catalogue on the page, never hard-coded in copy.
export type Guide = {
  slug: string;
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  lede: string;
  sections: { h: string; body: string[] }[];
  faqs: { q: string; a: string }[];
  pickIds: string[];
};

export const GUIDES: Guide[] = [
  {
    slug: "scented-candles-for-gifting",
    title: "Scented Candles for Gifting — How to Choose a Candle Gift",
    description:
      "How to choose a scented candle gift in India: match the candle to the occasion, the room and your budget, with hand-poured soy wax candles from LOVE CANDLE.",
    eyebrow: "Candle gifting guide",
    h1: "Scented candles for gifting, chosen well",
    lede: "A candle is one of the few gifts that suits almost everyone — it is useful, it is personal without being risky, and it turns an ordinary evening into a small occasion. The trick is matching the candle to the person, the room and the moment.",
    sections: [
      {
        h: "Start with the occasion",
        body: [
          "For birthdays and thank-you gifts, a sculpted flower candle reads as cheerful and thoughtful without needing to know the recipient's exact taste. For anniversaries and weddings, a jar candle suits a home the couple will actually live in — it burns longer, sits safely on a side table, and keeps giving after the flowers are gone.",
          "For housewarmings, choose something that works in a living room: a medium or large candle with a gentle, welcoming character rather than a strong, room-filling one. For festive hampers and return gifts, small moulded candles are made for the job — they look beautiful in a box, travel well, and let you gift the same warmth to many people.",
        ],
      },
      {
        h: "Match the candle to the room",
        body: [
          "A candle that is perfect in a bedroom can disappear in a large living room, and a strong candle can overwhelm a small study. As a rule of thumb, small moulded candles suit desks, bedside tables and bathrooms; jar candles suit living rooms and dining tables where the fragrance has space to open up.",
          "If you are unsure, choose the gentler option. A gift that is slightly too soft is still enjoyed; a gift that is too strong often stays unlit in a cupboard.",
        ],
      },
      {
        h: "Set a budget, then choose the shape",
        body: [
          "Candle gifts work at almost every budget. Small sculpted candles make sweet add-ons to a card or hamper and are ideal as return gifts in quantity. Mid-sized flower candles stand on their own as a birthday or thank-you gift. A full jar candle is the premium gesture — the one to send when the gift itself is the message.",
          "Every LOVE CANDLE price includes GST, and delivery is shown before you pay, so the total you see at checkout is the total you pay. You can also add a gift note at checkout and we will include it with the parcel.",
        ],
      },
      {
        h: "Make it feel personal",
        body: [
          "The most remembered candle gifts come with one honest line: why you chose it. A short gift note — \"for your first evening in the new home\" — turns a beautiful object into a keepsake. If the recipient loves flowers, a peony or daisy shape says it without words; if they love cosy evenings, a jar candle says it better.",
          "Not sure which scent family they would like? Our fragrance guide walks through the families in plain words, and the gifting guide matches candles to occasions and budgets using the live catalogue.",
        ],
      },
    ],
    faqs: [
      {
        q: "Are scented candles a good gift?",
        a: "Yes — a scented candle suits birthdays, anniversaries, housewarmings and festive hampers because it is useful, decorative and personal without being risky. Match the size to the room: small moulded candles for desks and bedside tables, jar candles for living rooms.",
      },
      {
        q: "Which candle should I gift if I do not know their taste?",
        a: "Choose a gentle, widely liked style — a sculpted flower candle for a cheerful gesture, or a jar candle for a home gift. Gentler is safer than stronger when you are unsure.",
      },
      {
        q: "Can I add a gift note to a LOVE CANDLE order?",
        a: "Yes. Add a short gift note at checkout and we will include it with the parcel. Prices include GST and delivery is shown before you pay.",
      },
    ],
    pickIds: ["LC-009", "LC-002", "LC-004", "LC-005"],
  },
  {
    slug: "soy-wax-vs-paraffin-candles",
    title: "Soy Wax vs Paraffin Candles — An Honest Comparison",
    description:
      "Soy wax vs paraffin candles compared honestly: burn, fragrance throw, soot, cost and sustainability — and why LOVE CANDLE hand-pours soy and soy-gel blend candles in India.",
    eyebrow: "Candle wax guide",
    h1: "Soy wax vs paraffin candles",
    lede: "Every candle is mostly wax, so the wax decides how it burns, how it smells and what it leaves behind. Here is the honest comparison — including where paraffin genuinely does well.",
    sections: [
      {
        h: "What each wax is",
        body: [
          "Paraffin is refined from petroleum. It is the traditional candle wax: inexpensive, very consistent, and able to hold a high fragrance load, which is why many strongly scented mass-market candles use it.",
          "Soy wax is made from hydrogenated soybean oil, a renewable plant source. It is softer than paraffin, melts at a lower temperature, and is the wax LOVE CANDLE hand-pours for every candle in the shop.",
        ],
      },
      {
        h: "How they burn",
        body: [
          "Because soy wax melts at a lower temperature, a soy candle generally burns more slowly and can last longer than a similar-sized paraffin candle. The melt pool forms gently, which suits jar candles and longer, calmer burns.",
          "Paraffin burns hotter and can throw fragrance further, faster. The trade-off is more soot on the jar and in the air if the wick is too long or the candle is burned in a draught — wick trimming matters with both waxes, and our candle care guide covers it.",
        ],
      },
      {
        h: "Fragrance: throw versus character",
        body: [
          "Paraffin usually wins on raw strength — it releases fragrance readily, so the scent fills a room quickly. Soy tends to give a softer, rounder throw that builds as the melt pool widens. Neither is automatically better: a bedroom often wants the gentler candle, a large living room the stronger one.",
          "If fragrance strength is your deciding factor, choose by room size and scent strength rather than by wax alone. Our guide to choosing a candle fragrance explains how the families and strengths differ.",
        ],
      },
      {
        h: "Sustainability and spills",
        body: [
          "Soy is a renewable, plant-based wax; paraffin is a fossil-fuel product. Soy wax is also water-soluble, so spills and finished jars clean up with warm soapy water — a small, practical advantage in a real home.",
          "Soy candles usually cost a little more to make, which is why handmade soy candles sit above the cheapest paraffin ones. For a gift or a candle you will burn at home every evening, most people find the slower burn and cleaner jar worth it.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is soy wax better than paraffin?",
        a: "It depends on what you value. Soy wax is plant-based and renewable, burns more slowly and cleans up with warm soapy water. Paraffin is cheaper and usually throws fragrance more strongly. LOVE CANDLE hand-pours soy wax for the slower, gentler burn.",
      },
      {
        q: "Do soy candles smell weaker?",
        a: "Soy wax typically gives a softer fragrance throw that builds as the candle burns, while paraffin releases scent faster. For bedrooms and smaller rooms the gentler throw is often preferred; for large rooms, choose a bigger candle.",
      },
      {
        q: "Are LOVE CANDLE candles made of soy wax?",
        a: "Yes — every candle in the shop is hand-poured soy wax, made in Delhi and delivered across India. Each product page lists its wax, size and approximate burn time.",
      },
    ],
    pickIds: ["LC-009", "LC-008", "LC-002", "LC-003"],
  },
  {
    slug: "how-to-choose-candle-fragrance",
    title: "How to Choose a Candle Fragrance — Families & Room Size",
    description:
      "How to choose a candle fragrance by scent family, room size and strength — floral, fresh, woody, sweet and romantic candles explained in plain words.",
    eyebrow: "Fragrance guide",
    h1: "How to choose a candle fragrance",
    lede: "Fragrance is personal, but it is not random. Scent families, room size and strength predict most of whether a candle will feel right — here is how to use all three.",
    sections: [
      {
        h: "Know the scent families",
        body: [
          "Floral candles — peony, rose, jasmine-style scents — feel soft, romantic and familiar; they suit bedrooms, baths and gifts for flower lovers. Fresh and clean scents feel like open windows: light, airy and easy in kitchens, studies and daytime rooms.",
          "Woody and warm scents feel like evening — deeper, cosier, made for living rooms and slow nights. Sweet and gourmand scents feel comforting and playful, lovely in winter and for anyone with a sweet tooth. Romantic blends sit between floral and warm, and are the classic anniversary choice. The shop files every candle by family so you can browse by mood.",
        ],
      },
      {
        h: "Match strength to room size",
        body: [
          "Fragrance strength is really about volume of air. A small moulded candle perfumes a desk or bedside beautifully and will be lost in a double-height living room. A jar candle is built for shared spaces and longer burns.",
          "When in doubt, size up for living rooms and keep bedrooms gentle. A candle you have to lean towards is too small for the room; a candle you notice from the doorway within minutes may be too strong for a small space.",
        ],
      },
      {
        h: "Think in top, heart and base notes",
        body: [
          "A fragrance unfolds in layers. Top notes are the first impression — bright and light. Heart notes are the character of the candle once it is burning. Base notes are what lingers in the room afterwards, usually the warmest part of the scent.",
          "If a candle smells lovely unlit but different while burning, that is the layers at work: the cold sniff shows mostly the top, the burn reveals the heart and base. Judge a candle after thirty minutes of burning, not from the first sniff.",
        ],
      },
      {
        h: "Choosing for someone else",
        body: [
          "Gift the family, not the exact flower. If they keep fresh flowers at home, go floral. If their home smells of coffee and baked things, go sweet and warm. If you truly do not know, a gentle floral or fresh candle is the safest, most widely liked choice.",
          "And remember the shape speaks too: a sculpted peony or daisy is a gift even before it is lit, while a jar candle promises many evenings. Our gifting guide pairs shapes with occasions.",
        ],
      },
    ],
    faqs: [
      {
        q: "Which candle fragrance is best for a bedroom?",
        a: "Soft floral or gentle romantic scents suit bedrooms, in a small or medium candle. Keep the strength gentle — a bedroom candle should be noticed softly, not from the doorway.",
      },
      {
        q: "Which candle scent is best for a living room?",
        a: "Woody and warm or sweet scents in a jar candle suit living rooms, because the larger candle and deeper fragrance fill a shared space over a longer burn.",
      },
      {
        q: "Why does my candle smell different when lit?",
        a: "Fragrance unfolds in top, heart and base notes. Unlit you smell mostly the top notes; while burning, the heart and base notes open up. Judge a candle after about thirty minutes of burning.",
      },
    ],
    pickIds: ["LC-002", "LC-009", "LC-003", "LC-008"],
  },
  {
    slug: "seasonal-candle-gift-guide",
    title: "Candle Gift Guide — Diwali, Valentine's Day & Birthdays",
    description:
      "A seasonal candle gift guide for India: Diwali hampers, Valentine's Day, birthdays, anniversaries and housewarmings, with hand-poured soy wax candles.",
    eyebrow: "Seasonal gift guide",
    h1: "A candle for every season of giving",
    lede: "India gives generously and often — Diwali hampers, Valentine's evenings, birthdays, anniversaries, new homes. A candle fits every one of these moments; here is how to choose for each.",
    sections: [
      {
        h: "Diwali and festive hampers",
        body: [
          "Diwali is a festival of light, so a candle is never out of place in a hamper. Small sculpted candles tuck beautifully beside dry fruits and sweets, and a jar candle anchors a premium hamper meant for a client or a close family member.",
          "Order festive gifts early: delivery across India takes a few working days after dispatch, and the last week before Diwali is when every courier is busiest. The shipping page gives current timelines so your hamper arrives before the celebration, not after it.",
        ],
      },
      {
        h: "Valentine's Day and anniversaries",
        body: [
          "For romantic occasions, the shape and the setting matter as much as the scent. A rose or peony candle says the quiet part out loud; a jar candle lit over dinner does the rest. Add a gift note at checkout — one honest line is remembered longer than the wrapping.",
          "If you are planning an evening rather than a parcel, choose a candle that burns for hours, trim the wick before lighting, and let the first burn melt to the edges. Our candle care guide keeps the flame clean all evening.",
        ],
      },
      {
        h: "Birthdays and thank-you gifts",
        body: [
          "Birthdays reward cheerful choices: sculpted flowers, bright shapes, candles that look like a small celebration before they are even lit. For a colleague or teacher, a small moulded candle with a card is thoughtful without being over-familiar.",
          "Return gifts follow the same logic at quantity: one small candle per guest, identical and pretty, keeps the budget predictable and the table beautiful.",
        ],
      },
      {
        h: "Housewarmings and new beginnings",
        body: [
          "A new home gift should be useful in the first week. A jar candle for the living room — gentle, welcoming, long-burning — is lit the first evening and remembered every evening after. Pair it with a note wishing them light in the new home and the gift is complete.",
          "Whatever the season, every LOVE CANDLE candle is hand-poured soy wax, priced with GST included, and delivered across India. Browse the shop by scent family, or start from the gifting guide if you are choosing by occasion and budget.",
        ],
      },
    ],
    faqs: [
      {
        q: "What candle should I gift for Diwali?",
        a: "Small sculpted candles suit Diwali hampers and return gifts; a jar candle anchors a premium hamper. Order early, as delivery takes a few working days and couriers are busiest in the last week before Diwali.",
      },
      {
        q: "What is a good Valentine's Day candle gift?",
        a: "A rose or peony shaped candle, or a long-burning jar candle for a dinner at home, with a short gift note added at checkout. Romantic and floral scent families suit the occasion best.",
      },
      {
        q: "When should I order a candle gift in India?",
        a: "Allow for dispatch plus delivery time — check the shipping page for current timelines and order a few days ahead of the occasion, earlier during festive weeks.",
      },
    ],
    pickIds: ["LC-005", "LC-002", "LC-009", "LC-001"],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
