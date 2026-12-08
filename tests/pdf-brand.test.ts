import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { BRAND_FOOTER, brandPdf, BrandSkip } from "@/lib/pdf/brand";

/** docs/18 S2 — website line on every page, link annotation, metadata, page count, skips. */

const URL = "https://www.slbook.website/ta/paper/2021-al-physics-past-paper-tamil";
const input = {
  text: BRAND_FOOTER("www.slbook.website"),
  url: URL,
  meta: {
    title: "2021 A/L பௌதிகவியல் கடந்தகால வினாத்தாள்",
    subject: "2021 A/L Physics Past Paper (Tamil medium)",
    keywords: ["2021", "A/L", "Physics", "past paper"],
    author: "SL Book",
    creator: "www.slbook.website",
  },
};

// 1×1 PNG — stands in for a scanned page image.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

async function fixture(opts: { text?: number; scan?: number; rotate?: number } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (let i = 0; i < (opts.text ?? 2); i++) {
    const p = doc.addPage([595, 842]);
    p.drawText(`Question ${i + 1}`, { x: 72, y: 760, size: 12, font });
    if (opts.rotate) p.setRotation({ type: "degrees", angle: opts.rotate } as never);
  }
  const img = await doc.embedPng(PNG);
  for (let i = 0; i < (opts.scan ?? 0); i++) {
    const p = doc.addPage([595, 842]);
    p.drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  }
  return doc.save();
}

async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const standardFontDataUrl = `${process.cwd().split("\\").join("/")}/node_modules/pdfjs-dist/standard_fonts/`;
  const task = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: false, standardFontDataUrl });
  const pdf = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    out.push(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  await task.destroy();
  return out;
}

const linkUris = (doc: PDFDocument) =>
  doc.getPages().map((p) => {
    const annots = p.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    return (annots?.asArray() ?? []).map((ref) => {
      const a = doc.context.lookup(ref, PDFDict);
      const action = a.lookup(PDFName.of("A"), PDFDict);
      return { subtype: a.get(PDFName.of("Subtype")), uri: (action.lookup(PDFName.of("URI"), PDFString) as PDFString).decodeText() };
    });
  });

describe("brandPdf", () => {
  it("adds the footer text to every page and keeps the page count", async () => {
    const original = await fixture({ text: 3 });
    const out = await brandPdf(original, input);
    expect(out.pages).toBe(3);
    expect(out.placements).toEqual({ bottom: 3, side: 0 });
    const texts = await pageTexts(out.bytes);
    expect(texts).toHaveLength(3);
    for (const t of texts) {
      expect(t).toContain("Downloaded from www.slbook.website");
      expect(t).toContain("free past papers & elaborations");
    }
  });

  it("adds a clickable link annotation to the paper page on every page", async () => {
    const out = await brandPdf(await fixture({ text: 2, scan: 1 }), input);
    const doc = await PDFDocument.load(out.bytes);
    const links = linkUris(doc);
    expect(links).toHaveLength(3);
    for (const l of links) expect(l).toEqual([{ subtype: PDFName.of("Link"), uri: URL }]);
  });

  it("sets PDF metadata (title from the dictionary, author, subject, keywords, creator)", async () => {
    const out = await brandPdf(await fixture(), input);
    const doc = await PDFDocument.load(out.bytes, { updateMetadata: false });
    expect(doc.getTitle()).toBe(input.meta.title);
    expect(doc.getAuthor()).toBe("SL Book");
    expect(doc.getSubject()).toBe(input.meta.subject);
    expect(doc.getKeywords()).toContain("Physics");
    expect(doc.getCreator()).toBe("www.slbook.website");
  });

  it("scanned (image-only) pages get the rotated side line instead of the bottom line", async () => {
    const out = await brandPdf(await fixture({ text: 1, scan: 2 }), input);
    expect(out.placements).toEqual({ bottom: 1, side: 2 });
    const texts = await pageTexts(out.bytes);
    expect(texts[2]).toContain("Downloaded from");
  });

  it("rotated pages keep the line on their visual bottom edge (link inside the page)", async () => {
    const out = await brandPdf(await fixture({ text: 1, rotate: 90 }), input);
    const doc = await PDFDocument.load(out.bytes);
    const page = doc.getPage(0);
    const annots = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray)!;
    const rect = doc.context.lookup(annots.get(0), PDFDict).lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString()));
    // /Rotate 90: the visual bottom edge is the right edge of user space (x ≈ width).
    expect(rect[0]).toBeGreaterThan(560);
    expect(rect[2]).toBeLessThanOrEqual(595 + 1);
  });

  it("skips encrypted PDFs", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.context.trailerInfo.Encrypt = doc.context.obj({ Filter: "Standard", V: 1, R: 2 });
    const bytes = await doc.save({ useObjectStreams: false });
    await expect(brandPdf(bytes, input)).rejects.toMatchObject({ reason: "encrypted" });
  });

  it("skips corrupt files", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7\nthis is not really a pdf");
    const err = await brandPdf(bytes, input).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BrandSkip);
    expect((err as BrandSkip).reason).toMatch(/corrupt|empty/);
  });
});
