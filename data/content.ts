// EDIT: website copy that needs YOUR input. Nothing here is invented.
// While a list is empty, the related section either hides or shows a clearly marked placeholder.

// Set to false at launch to hide every dashed "placeholder" note on public pages.
export const showPlaceholders = false;

// Genuine customer words only. Leave empty until you have real ones; the section stays hidden.
// Example: { quote: "…", name: "Customer name", place: "City" }
export type Testimonial = { quote: string; name: string; place?: string };
export const testimonials: Testimonial[] = [];

// Your story, in your own words: one string per paragraph. Used on /our-story.
export const founderStory: string[] = [
  "LOVE CANDLE began in Delhi with a simple belief: a candle is never just a candle. It is the pause before a celebration, the warmth on a bedside table, the small gift that says what words sometimes cannot.",
  "Every candle is made in small batches — wax blended, fragrance measured, wicks set and each piece finished by hand. From sculpted flowers to festive trees, our designs are made to be gifted, lit and remembered.",
  "Today, LOVE CANDLE candles travel from our Delhi studio to homes across India, carrying a little light into birthdays, anniversaries, weddings and quiet evenings alike.",
];
export const philosophy: string[] = [
  "We believe fragrance should feel personal. That is why we keep our collections small and considered — each scent chosen to suit a mood, a room or a moment, rather than to fill a shelf.",
  "And we believe gifting should feel effortless. Every order is confirmed personally on WhatsApp, packed with care, and sent with a thank-you card — because the person receiving your candle should feel the thought behind it.",
];

// Gifting occasions (each opens a prefilled WhatsApp enquiry).
export const occasions = [
  { name: "Birthday", line: "Make the day glow" },
  { name: "Anniversary", line: "Something romantic" },
  { name: "Wedding", line: "For the new home" },
  { name: "Housewarming", line: "A warm welcome" },
  { name: "Festive", line: "Light up the season" },
];

// General candle-care and safety guidance (standard practice, not product claims). Review before launch.
export const careTips = [
  "Let the first burn last long enough for the whole top layer of wax to melt. This helps the candle burn evenly.",
  "Trim the wick to about 5 mm (¼ inch) before each burn.",
  "Keep the candle on a heat-safe surface, away from draughts, curtains and children. Never leave a burning candle unattended.",
];
