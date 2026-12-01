/**
 * Page-1 thumbnails for resources that have none (books and non-past-paper resources). Idempotent.
 *
 *   npm run thumbs:backfill                       # published PDFs without thumbKey (excludes free past papers)
 *   npm run thumbs:backfill -- --limit 50         # at most 50 this run
 *   npm run thumbs:backfill -- --all              # also drafts
 *   npm run thumbs:backfill -- --dry-run          # list what would be rendered
 *   npm run thumbs:backfill -- --pdf in.pdf --out out.webp   # render one local file (no DB / R2)
 *
 * Renders page 1 with pdf.js (legacy build) on @napi-rs/canvas, encodes a 600px WebP with sharp,
 * uploads it to the public bucket thumbs/{id}-{sha8}.webp and sets thumbKey / thumbWidth /
 * thumbHeight. New uploads get their thumbnail in the admin browser instead.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const THUMB_WIDTH = 600;
const arg = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

/** PDF bytes → { webp, width, height } of page 1 at 600px wide on a white background. */
export async function renderThumbnail(pdfBytes: Uint8Array): Promise<{ webp: Buffer; width: number; height: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = await import("@napi-rs/canvas");
  const sharp = (await import("sharp")).default;

  // Standard-14 fonts (Helvetica, Times…) come from pdfjs-dist's own font data in Node.
  const standardFontDataUrl = `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts").split(path.sep).join("/")}/`;
  const task = pdfjs.getDocument({ data: pdfBytes, useSystemFonts: false, standardFontDataUrl });
  const pdf = await task.promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
    const width = Math.round(viewport.width);
    const height = Math.round(viewport.height);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    // pdf.js accepts the @napi-rs/canvas context in Node (its own NodeCanvasFactory uses it too).
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement, // Node canvas stands in for the DOM canvas
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;
    const png = canvas.toBuffer("image/png");
    const webp = await sharp(png).webp({ quality: 72, effort: 5 }).toBuffer();
    return { webp, width, height };
  } finally {
    await task.destroy();
  }
}

async function localMode(input: string, output: string) {
  const { webp, width, height } = await renderThumbnail(new Uint8Array(await readFile(input)));
  await writeFile(output, webp);
  console.log(`${output}: ${width}×${height}, ${(webp.length / 1024).toFixed(1)} KB`);
}

async function main() {
  const pdfPath = arg("--pdf");
  if (pdfPath) return localMode(pdfPath, arg("--out") ?? "thumbnail.webp");

  const dryRun = process.argv.includes("--dry-run");
  const limit = Number(arg("--limit") ?? Infinity);
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const { AuditLog, Category, Resource } = await import("@/lib/db/models");
  const { getObjectBytes, putObject, IMMUTABLE_CACHE } = await import("@/lib/r2/objects");
  const { thumbKey } = await import("@/lib/r2/keys");
  const { trusted } = await import("@/lib/db/trusted");

  const conn = await connectDb();
  console.log(`Connected to database "${conn.connection.name}"${dryRun ? " (dry run)" : ""}`);
  const pastPapers = await Category.findOne({ slug: "past-papers" }, { _id: 1 }).lean();
  let done = 0;
  let failed = 0;
  try {
    const filter = {
      thumbKey: trusted({ $exists: false }),
      mime: "application/pdf" as const,
      ...(pastPapers ? { $nor: [trusted({ isPaid: false, categoryId: pastPapers._id })] } : {}),
      ...(process.argv.includes("--all") ? {} : { status: "published" as const }),
    };
    const docs = await Resource.find(filter, { bucket: 1, r2Key: 1, slug: 1, isPaid: 1, categoryId: 1 }).sort({ publishedAt: -1 }).lean();
    console.log(`${docs.length} resource(s) without a thumbnail`);
    for (const d of docs.slice(0, Number.isFinite(limit) ? limit : undefined)) {
      if (dryRun) {
        console.log(`would render ${d.slug}`);
        continue;
      }
      try {
        const pdf = await getObjectBytes(d.bucket, d.r2Key);
        const { webp, width, height } = await renderThumbnail(pdf);
        const key = thumbKey(String(d._id), createHash("sha256").update(webp).digest("hex"));
        await putObject("public", key, webp, { contentType: "image/webp", cacheControl: IMMUTABLE_CACHE });
        await Resource.updateOne({ _id: d._id }, { $set: { thumbKey: key, thumbWidth: width, thumbHeight: height } });
        await AuditLog.create({ action: "resource.thumbnail", targetType: "resource", targetId: String(d._id), after: { thumbKey: key }, ua: "scripts/thumbs-backfill.ts" });
        done++;
        console.log(`✓ ${d.slug} (${(webp.length / 1024).toFixed(1)} KB)`);
      } catch (err) {
        failed++;
        console.warn(`✗ ${d.slug}: ${err instanceof Error ? err.message : err}`);
      }
    }
    console.log(`${done} thumbnail(s) created, ${failed} failed.`);
    if (done) console.log("Resource pages pick them up within a day, or on the next admin edit of each resource.");
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
