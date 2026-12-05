import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { SITE_NAME } from "@/shared/brand";

/**
 * Per-buyer watermark (docs/04-downloads.md §3): footer on every page
 * "Licensed to {email} · Order {orderId} · SL Book" (light grey, 8 pt) + PDF metadata.
 * Pure (bytes in → bytes out) so it is unit-testable; R2 caching lives in ensureWatermarked().
 */
export function watermarkText(email: string, orderId: string): string {
  return `Licensed to ${email} · Order ${orderId} · ${SITE_NAME}`;
}

/** Standard 14 fonts only encode WinAnsi: replace anything else so drawing never throws. */
export function toWinAnsiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E·–]/g, "?");
}

export async function watermarkPdf(original: Uint8Array, input: { email: string; orderId: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const text = toWinAnsiSafe(watermarkText(input.email, input.orderId));
  const size = 8;
  const width = font.widthOfTextAtSize(text, size);

  for (const page of doc.getPages()) {
    const { width: pageWidth } = page.getSize();
    page.drawText(text, {
      x: Math.max(12, (pageWidth - width) / 2),
      y: 10,
      size,
      font,
      color: rgb(0.6, 0.6, 0.6),
    });
  }

  doc.setAuthor(toWinAnsiSafe(`${SITE_NAME} — licensed to ${input.email}`));
  doc.setSubject(text);
  doc.setKeywords([toWinAnsiSafe(input.orderId)]);
  doc.setProducer(SITE_NAME);
  return doc.save();
}
