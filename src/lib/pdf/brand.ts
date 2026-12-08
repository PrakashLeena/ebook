import {
  degrees,
  EncryptedPDFError,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFStream,
  PDFString,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

/**
 * Website link on every page of a free past paper (docs/18 S2). Stamped ONCE at upload (and by the
 * one-off backfill) — downloads stay direct CDN redirects, never streamed through a function.
 * Pure: bytes in → bytes out, unit-tested.
 *
 * Placement must not cover content. pdf-lib can't see where content is, so pages are classified:
 *  - "text" page (has fonts): one 7 pt grey line centred inside the bottom 18 pt margin;
 *  - "scan" page (images only, no fonts — usually a full-bleed scan): 6 pt, 45 % opacity, rotated
 *    90° along the right edge, where scanned exam papers have their widest blank strip.
 * A clickable link annotation covers the line. Page /Rotate is honoured (placed on the visual edge).
 */

export const BRAND_FOOTER = (host: string) => `Downloaded from ${host} — free past papers & elaborations`;

export type BrandInput = {
  /** Footer text (WinAnsi: anything else becomes "?"). */
  text: string;
  /** Absolute URL the line links to. */
  url: string;
  meta: { title: string; subject: string; keywords: string[]; author: string; creator: string };
};

export type BrandResult = { bytes: Uint8Array; pages: number; placements: { bottom: number; side: number } };

export class BrandSkip extends Error {
  constructor(public readonly reason: "encrypted" | "corrupt" | "empty") {
    super(`PDF not branded: ${reason}`);
    this.name = "BrandSkip";
  }
}

const BOTTOM_SIZE = 7;
const SIDE_SIZE = 6;
const GREY = rgb(0.55, 0.55, 0.55);

/** Standard-14 fonts encode WinAnsi only; keep em dash / ampersand, replace the rest. */
export const winAnsi = (s: string) => s.replace(/[^\x20-\x7E—–·]/g, "?");

/** A page is a "scan" if its resources hold images but no fonts (inherited resources included). */
function isScanPage(page: PDFPage): boolean {
  const res = page.node.Resources();
  if (!res) return false;
  const fonts = res.lookupMaybe(PDFName.of("Font"), PDFDict);
  if (fonts && fonts.keys().length > 0) return false;
  const xobjects = res.lookupMaybe(PDFName.of("XObject"), PDFDict);
  if (!xobjects) return false;
  return xobjects.keys().some((k) => {
    const x = xobjects.lookup(k);
    return x instanceof PDFStream && x.dict.get(PDFName.of("Subtype")) === PDFName.of("Image");
  });
}

/**
 * Map a point / angle given in the page's *visual* frame (what a viewer shows after /Rotate) to
 * the unrotated user space pdf-lib draws in.
 */
function toUserSpace(rotation: number, w: number, h: number, vx: number, vy: number, vAngle: number) {
  switch (((rotation % 360) + 360) % 360) {
    case 90:
      return { x: w - vy, y: vx, angle: vAngle + 90 };
    case 180:
      return { x: w - vx, y: h - vy, angle: vAngle + 180 };
    case 270:
      return { x: vy, y: h - vx, angle: vAngle + 270 };
    default:
      return { x: vx, y: vy, angle: vAngle };
  }
}

/** Axis-aligned rectangle (user space) of a text run starting at (x,y) with the given angle. */
function runRect(x: number, y: number, angle: number, length: number, size: number): [number, number, number, number] {
  const a = (((angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const d = size * 0.3; // descender
  const u = size; // ascender-ish
  switch (a) {
    case 90:
      return [x - u, y, x + d, y + length];
    case 180:
      return [x - length, y - u, x, y + d];
    case 270:
      return [x - d, y - length, x + u, y];
    default:
      return [x, y - d, x + length, y + u];
  }
}

function addLink(doc: PDFDocument, page: PDFPage, rect: [number, number, number, number], url: string) {
  const annot = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: rect.map((n) => PDFNumber.of(Math.round(n * 100) / 100)),
    Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });
  const ref = doc.context.register(annot);
  const existing = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
  if (existing) existing.push(ref);
  else page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
}

function stamp(doc: PDFDocument, page: PDFPage, font: PDFFont, text: string, url: string): "bottom" | "side" {
  const { width: w, height: h } = page.getSize();
  const rotation = page.getRotation().angle;
  const swap = rotation % 180 !== 0;
  const vw = swap ? h : w;
  const vh = swap ? w : h;
  const scan = isScanPage(page);

  if (!scan) {
    const size = BOTTOM_SIZE;
    const len = font.widthOfTextAtSize(text, size);
    const vx = Math.max(6, (vw - len) / 2);
    const p = toUserSpace(rotation, w, h, vx, 6, 0); // baseline 6 pt from the bottom edge
    page.drawText(text, { x: p.x, y: p.y, size, font, color: GREY, rotate: degrees(p.angle) });
    addLink(doc, page, runRect(p.x, p.y, p.angle, len, size), url);
    return "bottom";
  }

  // Scan: along the right edge, reading bottom → top, vertically centred.
  const size = SIDE_SIZE;
  const len = Math.min(font.widthOfTextAtSize(text, size), vh - 12);
  const vx = vw - 4;
  const vy = Math.max(6, (vh - len) / 2);
  const p = toUserSpace(rotation, w, h, vx, vy, 90);
  page.drawText(text, { x: p.x, y: p.y, size, font, color: GREY, opacity: 0.45, rotate: degrees(p.angle) });
  addLink(doc, page, runRect(p.x, p.y, p.angle, len, size), url);
  return "side";
}

export async function brandPdf(original: Uint8Array, input: BrandInput): Promise<BrandResult> {
  let doc: PDFDocument;
  let pages: PDFPage[];
  try {
    // Load even encrypted files so we can tell them apart from broken ones (then refuse them).
    doc = await PDFDocument.load(original, { updateMetadata: false, ignoreEncryption: true, throwOnInvalidObject: true });
    if (doc.isEncrypted) throw new BrandSkip("encrypted");
    pages = doc.getPages();
  } catch (err) {
    if (err instanceof BrandSkip) throw err;
    if (err instanceof EncryptedPDFError) throw new BrandSkip("encrypted");
    throw new BrandSkip("corrupt");
  }
  if (pages.length === 0) throw new BrandSkip("empty");

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const text = winAnsi(input.text);
  const placements = { bottom: 0, side: 0 };
  for (const page of pages) placements[stamp(doc, page, font, text, input.url)]++;

  doc.setTitle(input.meta.title, { showInWindowTitleBar: true });
  doc.setAuthor(input.meta.author);
  doc.setSubject(input.meta.subject);
  doc.setKeywords(input.meta.keywords);
  doc.setCreator(input.meta.creator);
  doc.setProducer(input.meta.creator);
  doc.setModificationDate(new Date());

  return { bytes: await doc.save({ useObjectStreams: true }), pages: pages.length, placements };
}
