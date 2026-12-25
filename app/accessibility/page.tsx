import PolicyPage from "@/components/PolicyPage";
import "@/styles/product.css";
import "@/styles/home.css";

export const metadata = {
  title: "Accessibility",
  description: "How LOVE CANDLE keeps lovecandle.in usable for everyone, and how to reach us if anything is hard to use.",
  alternates: { canonical: "/accessibility" },
  openGraph: { title: "Accessibility — LOVE CANDLE", description: "How LOVE CANDLE keeps lovecandle.in usable for everyone.", url: "/accessibility" },
};

const sections = [
  {
    h: "Our commitment",
    body: [
      "We want everyone to be able to browse our candles, place an order and track it without difficulty. We design and test lovecandle.in against the Web Content Accessibility Guidelines (WCAG) 2.2 level AA as our target.",
    ],
  },
  {
    h: "What we do",
    body: [
      "Pages work with a keyboard, with visible focus and a skip-to-content link. Text and controls are checked for colour contrast and touch-target size on phone and desktop widths. Images that carry information have text alternatives, forms have labels and plain-language error messages, and motion respects your reduced-motion setting.",
      "If a candle is out of stock, the notify-me form works with a keyboard and a screen reader, and ordering on WhatsApp is always available as an alternative to online checkout.",
    ],
  },
  {
    h: "Known limits",
    body: [
      "Some product photographs are still being added, and a small number of pages show labelled illustrations until the real photographs arrive. Third-party pages we link to, such as WhatsApp, Instagram and the payment window, follow their own accessibility standards.",
    ],
  },
  {
    h: "Tell us if something is hard to use",
    body: [
      "If any part of the site is difficult with your device or assistive technology, message us on WhatsApp or email us and tell us the page and what happened. We will help you complete your order personally and fix the issue where we can.",
    ],
  },
];

export default function Page() {
  return (
    <PolicyPage
      eyebrow="Accessibility"
      title="Usable for everyone."
      lede="How we keep this shop accessible, and how to reach us if anything gets in your way."
      sections={sections}
      updated="25 December 2026"
    />
  );
}
