/**
 * Render page images for paid resources that are missing them (pagesReady !== true).
 *
 *   npm run pages:backfill -- --dry-run   # list what would be rendered
 *   npm run pages:backfill                # render + upload to the private bucket
 */
import { createCanvas, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import path from "node:path";

import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const DRY_RUN = process.argv.includes("--dry-run");

type CanvasAndContext = { canvas: Canvas; context: SKRSContext2D };

async function main() {
  const { connectDb } = await import("@/lib/db/connect");
  const { Resource } = await import("@/lib/db/models");
  const { trusted } = await import("@/lib/db/trusted");
  const { paidPageKey, paidPagePrefix } = await import("@/lib/r2/keys");
  const { getObjectBytes, headObject, putObject } = await import("@/lib/r2/objects");

  const conn = await connectDb();
  console.info(`Connected to database "${conn.connection.name}"${DRY_RUN ? " (dry run)" : ""}`);
  const resources = await Resource.find({ isPaid: true, pagesReady: trusted({ $ne: true }) }).select({
    _id: 1,
    slug: 1,
    r2Key: 1,
    sha256: 1,
    status: 1,
  });
  if (DRY_RUN) {
    for (const r of resources) console.info("would backfill", { resourceId: String(r._id), slug: r.slug, status: r.status });
    console.info(`${resources.length} paid resource(s) would be backfilled.`);
    return;
  }
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Standard-14 fonts (Helvetica, Times…) come from pdfjs-dist's own font data in Node.
  const standardFontDataUrl = `${path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts").split(path.sep).join("/")}/`;
  let failures = 0;
  for (const resource of resources) {
    const id = String(resource._id);
    const prefix = paidPagePrefix(id, resource.sha256);
    try {
      const data = await getObjectBytes("private", resource.r2Key);
      const loadingTask = pdfjs.getDocument({ data, useSystemFonts: false, standardFontDataUrl });
      const document = await loadingTask.promise;
      const factory = {
        create(width: number, height: number): CanvasAndContext {
          const canvas = createCanvas(width, height);
          return { canvas, context: canvas.getContext("2d") };
        },
        reset(target: CanvasAndContext, width: number, height: number) {
          target.canvas.width = width;
          target.canvas.height = height;
        },
        destroy(target: CanvasAndContext) {
          target.canvas.width = 0;
          target.canvas.height = 0;
        },
      };

      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        for (const width of [800, 1400] as const) {
          const key = paidPageKey(prefix, pageNumber, width);
          const existing = await headObject("private", key);
          if (existing?.contentType === "image/webp" && existing.size > 0) continue;

          const viewport = page.getViewport({ scale: width / baseViewport.width });
          const target = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
          await page.render({
            canvas: target.canvas as unknown as HTMLCanvasElement,
            canvasContext: target.context as unknown as CanvasRenderingContext2D,
            viewport,
          }).promise;
          const bytes = target.canvas.toBuffer("image/webp", 80);
          factory.destroy(target);
          await putObject("private", key, bytes, { contentType: "image/webp", cacheControl: "private, no-store" });
        }
        page.cleanup();
      }

      await loadingTask.destroy();
      await Resource.updateOne(
        { _id: resource._id, isPaid: true },
        { $set: { pagesPrefix: prefix, pageCount: document.numPages, pagesReady: true, pageWidths: [800, 1400] } },
      );
      console.info("pages backfill complete", { resourceId: id, pageCount: document.numPages });
    } catch (error) {
      failures += 1;
      console.error("pages backfill failed", {
        resourceId: id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  if (failures > 0) throw new Error(`${failures} paid resource(s) could not be backfilled`);
  console.info("pages backfill complete", { resources: resources.length });
}

main()
  .catch((error: unknown) => {
    console.error("pages backfill stopped", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    const { disconnectDb } = await import("@/lib/db/connect");
    await disconnectDb();
  });
