import { inflateSync } from "node:zlib";

import { PDFDocument, PDFRawStream, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { toWinAnsiSafe, watermarkPdf, watermarkText } from "@/lib/pdf/watermark";

async function twoPagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 2; i++) doc.addPage([595, 842]).drawText(`Page ${i + 1}`, { x: 50, y: 700, font, size: 12 });
  return doc.save();
}

/** All text shown with Tj in a PDF (content streams inflated, hex strings decoded). */
async function shownText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  let out = "";
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    let content: Buffer;
    try {
      content = inflateSync(Buffer.from(obj.contents));
    } catch {
      content = Buffer.from(obj.contents);
    }
    for (const m of content.toString("latin1").matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
      out += Buffer.from(m[1], "hex").toString("latin1") + "\n";
    }
  }
  return out;
}

describe("watermarkPdf", () => {
  it("stamps the licence footer on every page and sets metadata", async () => {
    const stamped = await watermarkPdf(await twoPagePdf(), { email: "buyer@example.com", orderId: "EB-abcdefgh12345678" });
    const doc = await PDFDocument.load(stamped);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getSubject()).toBe("Licensed to buyer@example.com · Order EB-abcdefgh12345678 · SL Book");
    expect(doc.getKeywords()).toContain("EB-abcdefgh12345678");

    const text = await shownText(stamped);
    const footer = toWinAnsiSafe(watermarkText("buyer@example.com", "EB-abcdefgh12345678")).replace("·", "·");
    expect(text.split("\n").filter((l) => l === footer)).toHaveLength(2); // once per page
  });

  it("never throws on non-Latin emails (replaced with ?)", async () => {
    await expect(watermarkPdf(await twoPagePdf(), { email: "ශිෂ්‍ය@example.lk", orderId: "EB-x" })).resolves.toBeInstanceOf(Uint8Array);
    expect(toWinAnsiSafe("அ@x.lk · –")).toBe("?@x.lk · –");
  });
});
