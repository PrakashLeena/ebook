import { createCanvas, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";

import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { paidPageKey, paidPagePrefix } from "@/lib/r2/keys";
import { getObjectBytes, headObject, putObject } from "@/lib/r2/objects";

type CanvasAndContext = { canvas: Canvas; context: SKRSContext2D };

async function main() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  await connectDb();
  const resources = await Resource.find({ isPaid: true, pagesReady: { $ne: true } }).select({
    _id: 1,
    r2Key: 1,
    sha256: 1,
    status: 1,
  });
  let failures = 0;
  for (const resource of resources) {
    const id = String(resource._id);
    const prefix = paidPagePrefix(id, resource.sha256);
    try {
      const data = await getObjectBytes("private", resource.r2Key);
      const loadingTask = pdfjs.getDocument({ data });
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

main().catch((error: unknown) => {
  console.error("pages backfill stopped", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
