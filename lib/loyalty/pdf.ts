import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { loyaltyConfig } from "./config";

// A4 = 595.28 x 841.89 pt. Card 85x55mm = 240.9 x 155.9 pt. 2 cols x 4 rows = 8 per sheet.
const MM = 72 / 25.4;
const CARD_W = 85 * MM, CARD_H = 55 * MM;
const PAGE_W = 210 * MM, PAGE_H = 297 * MM;
const MARGIN_X = (PAGE_W - 2 * CARD_W) / 2;
const MARGIN_Y = (PAGE_H - 4 * CARD_H) / 2;

export async function buildCardsPdf(codes: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.07), rose = rgb(0.69, 0.31, 0.43), grey = rgb(0.4, 0.38, 0.36);
  const cream = rgb(0.99, 0.97, 0.94);

  for (let p = 0; p * 8 < codes.length; p++) {
    const page = pdf.addPage([PAGE_W, PAGE_H]);
    for (let i = 0; i < 8; i++) {
      const code = codes[p * 8 + i];
      if (!code) break;
      const col = i % 2, row = Math.floor(i / 2);
      const x = MARGIN_X + col * CARD_W;
      const yTop = PAGE_H - MARGIN_Y - row * CARD_H;
      const y = yTop - CARD_H;
      // thank-you card background + border + cut marks
      page.drawRectangle({ x, y, width: CARD_W, height: CARD_H, color: cream, borderColor: rose, borderWidth: 0.8 });
      const cm = 6;
      for (const [cx, cy] of [[x, y], [x + CARD_W, y], [x, yTop], [x + CARD_W, yTop]] as const) {
        page.drawLine({ start: { x: cx - cm, y: cy }, end: { x: cx + cm, y: cy }, thickness: 0.4, color: grey });
        page.drawLine({ start: { x: cx, y: cy - cm }, end: { x: cx, y: cy + cm }, thickness: 0.4, color: grey });
      }
      const url = `${loyaltyConfig.siteUrl}/reward/${code}`;
      const png = await QRCode.toBuffer(url, { width: 360, margin: 1, errorCorrectionLevel: "M" });
      const img = await pdf.embedPng(png);
      const qrSize = 28 * MM;
      const qrX = x + CARD_W - qrSize - 6 * MM;
      page.drawImage(img, { x: qrX, y: y + (CARD_H - qrSize) / 2, width: qrSize, height: qrSize });
      const tx = x + 6 * MM;
      // Thank-you message
      page.drawText("Thank You!", { x: tx, y: yTop - 13 * MM, size: 17, font: serif, color: rose });
      page.drawText("for your order", { x: tx, y: yTop - 19 * MM, size: 10, font: serifItalic, color: ink });
      page.drawText("We hope your candle brings warmth", { x: tx, y: yTop - 25 * MM, size: 7.5, font: sans, color: grey });
      page.drawText("and light to your home.", { x: tx, y: yTop - 28.5 * MM, size: 7.5, font: sans, color: grey });
      // Gift / coupon line. Helvetica has no ₹ glyph; print "Rs." on paper (website shows ₹).
      page.drawText("A little gift for you:", { x: tx, y: yTop - 35 * MM, size: 8, font: sans, color: ink });
      page.drawText(`Scan to claim Rs.${loyaltyConfig.couponValue} off`, { x: tx, y: yTop - 39.5 * MM, size: 9.5, font: sansBold, color: rose });
      page.drawText("your next order", { x: tx, y: yTop - 43.5 * MM, size: 9.5, font: sansBold, color: rose });
      page.drawText(`Coupon code starts with LOVE · Min. order Rs.${loyaltyConfig.couponMinOrder}`, { x: tx, y: y + 8.5 * MM, size: 6, font: sans, color: grey });
      page.drawText(loyaltyConfig.brandName, { x: tx, y: y + 4.5 * MM, size: 7, font: serif, color: ink });
      page.drawText(`Code: ${code}`, { x: qrX, y: y + 4.5 * MM, size: 6, font: sans, color: grey });
    }
  }
  return pdf.save();
}
