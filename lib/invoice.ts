import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { site } from "@/data/config";
import type { LegalSettings } from "./legal-settings";
import { orderNumberOf, type OrderRecord } from "./orders";
import { gstBreakup, gstHeads, HSN_CODE } from "./round3-core";

// Tax invoice / packing slip PDF generated from the saved order record.
// Prices are GST-inclusive (candles: 5% GST, HSN 3406); the breakup is
// derived from the inclusive amounts so the invoice always reconciles
// with what the customer actually paid. pdf-lib's Helvetica has no rupee
// glyph, so amounts are printed as "Rs." like the thank-you cards.

const rs = (n: number) =>
  `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clean = (t: string) => t.replace(/[^\x20-\x7E]/g, "-");

export async function buildOrderPdf(
  order: OrderRecord,
  legal: LegalSettings,
  kind: "invoice" | "packing"
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.16, 0.12, 0.1);
  const muted = rgb(0.45, 0.4, 0.36);
  let y = 790;
  const left = 48;
  const right = 547;
  const draw = (text: string, x: number, size = 10, f = font, color = ink) => {
    page.drawText(clean(text), { x, y, size, font: f, color });
  };
  const drawRight = (text: string, size = 10, f = font, color = ink) => {
    const t = clean(text);
    page.drawText(t, { x: right - f.widthOfTextAtSize(t, size), y, size, font: f, color });
  };
  const line = () => {
    page.drawLine({ start: { x: left, y: y + 4 }, end: { x: right, y: y + 4 }, thickness: 0.6, color: muted });
    y -= 14;
  };

  const isTaxInvoice = kind === "invoice" && order.status === "paid";
  draw(legal.legalName || site.legalName, left, 18, bold);
  drawRight(kind === "packing" ? "PACKING SLIP" : isTaxInvoice ? "TAX INVOICE" : "ORDER RECEIPT", 13, bold);
  y -= 16;
  draw(site.address, left, 9, font, muted);
  y -= 13;
  draw(`GSTIN: ${site.gstin}`, left, 9, font, muted);
  if (legal.grievanceOfficerContact) drawRight(`Contact: ${legal.grievanceOfficerContact}`, 9, font, muted);
  y -= 22;
  line();

  const date = new Date(order.paidAt ?? order.createdAt);
  const dateLabel = date.toLocaleDateString("en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  });
  if (kind === "invoice") {
    draw(`Invoice number: ${order.invoiceNo ?? orderNumberOf(order.id)}`, left, 10, bold);
    drawRight(`Date: ${dateLabel}`);
    y -= 15;
  }
  draw(`Order number: ${orderNumberOf(order.id)}`, left);
  drawRight(`Order date: ${new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}`);
  y -= 24;

  draw(kind === "packing" ? "Deliver to:" : "Billed to:", left, 10, bold);
  y -= 14;
  draw(kind === "invoice" ? (order.customer.buyerName ?? order.customer.name) : order.customer.name, left);
  y -= 13;
  // Wrap the address at ~70 characters.
  const addr = `${order.customer.address} - ${order.customer.pincode}`;
  for (let i = 0; i < addr.length; i += 70) {
    draw(addr.slice(i, i + 70), left, 9.5);
    y -= 12;
  }
  draw(`Phone: ${kind === "invoice" ? (order.customer.buyerPhone ?? order.customer.phone) : order.customer.phone}`, left, 9.5, font, muted);
  y -= 13;
  if (order.customer.isGift) {
    draw(
      kind === "invoice"
        ? `Deliver to: ${order.customer.name} (${order.customer.phone})`
        : `Buyer contact: ${order.customer.buyerName ?? ""} (${order.customer.buyerPhone ?? ""})`,
      left, 9.5, font, muted
    );
    y -= 13;
  }
  if (kind === "invoice" && order.customer.email) {
    draw(`Email: ${order.customer.email}`, left, 9.5, font, muted);
    y -= 13;
  }
  y -= 9;
  line();

  // Items table
  draw("Item", left, 9, bold, muted);
  draw("HSN", 320, 9, bold, muted);
  draw("Qty", 370, 9, bold, muted);
  drawRight("Amount (incl. GST)", 9, bold, muted);
  y -= 16;
  for (const l of order.lines) {
    draw(l.name.slice(0, 44), left);
    draw(HSN_CODE, 320);
    draw(String(l.qty), 372);
    drawRight(rs(l.lineTotal));
    y -= 15;
  }
  if (order.giftWrapFee > 0) {
    draw("Gift wrap", left);
    draw("-", 320);
    draw("1", 372);
    drawRight(rs(order.giftWrapFee));
    y -= 15;
  }
  line();

  if (kind === "packing") {
    if (order.giftNote) {
      draw("Gift note:", left, 10, bold);
      y -= 14;
      draw(order.giftNote.slice(0, 90), left, 9.5);
      y -= 20;
    }
    draw("Packed with care by LOVE CANDLE. Thank you for your order.", left, 9.5, font, muted);
    return doc.save();
  }

  const row = (label: string, value: string, f = font) => {
    draw(label, 330, 10, f);
    drawRight(value, 10, f);
    y -= 15;
  };
  row("Subtotal", rs(order.subtotal));
  if (order.discount > 0) row("Coupon discount", `- ${rs(order.discount)}`);
  if (order.giftWrapFee > 0) row("Gift wrap", rs(order.giftWrapFee));
  row("Delivery", order.deliveryConfigured ? (order.delivery > 0 ? rs(order.delivery) : "Free") : "To be confirmed");
  row("Total", rs(order.total), bold);
  y -= 8;

  // GST breakup on the taxable supply (goods + gift wrap + delivery,
  // after discount). Delivery/gift wrap are part of the composite supply.
  const supply = Math.max(0, order.total);
  const { taxable, tax } = gstBreakup(supply);
  const heads = gstHeads(order.customer.pincode, tax);
  draw("GST breakup (5% on candles, HSN 3406; prices are GST-inclusive)", left, 9.5, bold);
  y -= 15;
  row("Taxable value", rs(taxable));
  if (heads.igst > 0) row("IGST @ 5%", rs(heads.igst));
  else {
    row("CGST @ 2.5%", rs(heads.cgst));
    row("SGST @ 2.5%", rs(heads.sgst));
  }
  y -= 10;
  if (order.paymentId) {
    draw(`Payment ID: ${order.paymentId}`, left, 9, font, muted);
    y -= 13;
  }
  draw(
    isTaxInvoice
      ? "This is a computer-generated tax invoice."
      : "This receipt is not a tax invoice. A tax invoice is issued once payment is complete.",
    left, 9, font, muted
  );
  y -= 13;
  draw("Thank you for shopping with LOVE CANDLE.", left, 9.5, font, muted);
  return doc.save();
}
