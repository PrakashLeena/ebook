/**
 * Page images for free PDFs (docs/19 T5.2) and before/after QA sheets for compression.
 * Ghostscript renders PNGs; @napi-rs/canvas scales them and encodes WebP. Scripts only — not the app.
 */
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createCanvas, loadImage, type Image } from "@napi-rs/canvas";

import { renderPage, run, ghostscript } from "./ghostscript";

const WIDE = 1000;
const NARROW = 480;

/** Render every page and upload `{n}.webp` (1000px) + `{n}-480.webp` under previews/{id}/{sha8}/. */
export async function renderPreviews(input: { id: string; sha256: string; file: string; dir: string }) {
  const { putObject, IMMUTABLE_CACHE } = await import("@/lib/r2/objects");
  const { previewKey, previewPrefix } = await import("@/lib/r2/keys");
  mkdirSync(input.dir, { recursive: true });
  // ~130 dpi ≈ 1075px for A4 — a little over 1000 so the downscale stays sharp.
  run(ghostscript(), [
    "-q", "-dSAFER", "-dNOPAUSE", "-dBATCH", "-sDEVICE=png16m", "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", "-r130",
    "-o", path.join(input.dir, "p-%04d.png"), input.file,
  ]);
  const files = readdirSync(input.dir).filter((f) => /^p-\d{4}\.png$/.test(f)).sort();
  const prefix = previewPrefix(input.id, input.sha256);
  const heights: number[] = [];
  let bytes = 0;
  for (const [i, f] of files.entries()) {
    const img = await loadImage(readFileSync(path.join(input.dir, f)));
    for (const width of [WIDE, NARROW] as const) {
      const height = Math.round((img.height / img.width) * width);
      const c = createCanvas(width, height);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const webp = await c.encode("webp", width === WIDE ? 78 : 70);
      bytes += webp.byteLength;
      await putObject("public", previewKey(prefix, i + 1, width), webp, { contentType: "image/webp", cacheControl: IMMUTABLE_CACHE });
      if (width === WIDE) heights.push(height);
    }
  }
  return { prefix, pages: files.length, heights, bytes };
}

/**
 * Side-by-side QA image: page 1 and the middle page, before | after, each with a 1:1 crop of the
 * top-left text area at 150 dpi (what a student zooming on a phone sees).
 */
export async function qaSheet(o: { before: string; after: string; pages: number; out: string; dir: string; label: string }) {
  const pages = [...new Set([1, Math.max(1, Math.ceil(o.pages / 2))])];
  const COL = 560;
  const CROP_H = 380;
  const load = async (file: string, page: number, dpi: number, tag: string) => {
    const png = path.join(o.dir, `qa-${tag}-${page}-${dpi}.png`);
    renderPage(file, page, dpi, png);
    return loadImage(readFileSync(png));
  };
  const rows: { thumb: [Image, Image]; crop: [Image, Image]; page: number }[] = [];
  for (const p of pages) {
    rows.push({
      page: p,
      thumb: [await load(o.before, p, 72, "b"), await load(o.after, p, 72, "a")],
      crop: [await load(o.before, p, 150, "b"), await load(o.after, p, 150, "a")],
    });
  }
  const thumbH = (img: Image) => Math.round((img.height / img.width) * COL);
  const H = 48 + rows.reduce((s, r) => s + 34 + Math.max(thumbH(r.thumb[0]), thumbH(r.thumb[1])) + 12 + CROP_H + 24, 0);
  const W = COL * 2 + 36;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(o.label, 12, 30);
  let y = 48;
  for (const r of rows) {
    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = "#334155";
    ctx.fillText(`Page ${r.page} — BEFORE`, 12, y + 20);
    ctx.fillText(`Page ${r.page} — AFTER`, COL + 24, y + 20);
    y += 34;
    const th = Math.max(thumbH(r.thumb[0]), thumbH(r.thumb[1]));
    r.thumb.forEach((img, k) => ctx.drawImage(img, 12 + k * (COL + 12), y, COL, thumbH(img)));
    y += th + 12;
    // 1:1 crop from 150 dpi: 8 % in from the left, 10 % down (question text on exam papers).
    r.crop.forEach((img, k) => {
      const sx = Math.round(img.width * 0.08);
      const sy = Math.round(img.height * 0.1);
      ctx.drawImage(img, sx, sy, COL, CROP_H, 12 + k * (COL + 12), y, COL, CROP_H);
      ctx.strokeStyle = "#94a3b8";
      ctx.strokeRect(12 + k * (COL + 12), y, COL, CROP_H);
    });
    y += CROP_H + 24;
  }
  writeFileSync(o.out, await c.encode("png"));
}
