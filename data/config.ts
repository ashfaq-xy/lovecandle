// Business details shown across the site (footer, contact, policies).
export const site = {
  whatsapp: "918826069662", // country code + number, no + or spaces
  email: "hello@lovecandle.in", // public brand email (Zoho Mail)
  supportEmail: "support@lovecandle.in", // returns, refunds and complaints
  instagram: "https://instagram.com/lovecandle.in",
  announcements: ["Discover the art of fragrance", "Thoughtful gifting, beautifully scented"],
  legalName: "Love Candle",
  gstin: "07AQSPI3075M1Z8",
  address: "Ground Floor, 301 Baba Faridpuri, Munshi Ram Sethi Marg, Patel Nagar West, New Delhi 110008",
};
export const wa = (t: string) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(t)}`;
