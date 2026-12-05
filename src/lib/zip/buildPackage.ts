import "server-only";

import { once } from "node:events";
import { PassThrough } from "node:stream";

import { Upload } from "@aws-sdk/lib-storage";
import { ZipArchive } from "archiver";

import { bucketName, getS3, type BucketKind } from "@/lib/r2/client";
import { bundleKey } from "@/lib/r2/keys";
import { getObjectStream, headObject } from "@/lib/r2/objects";
import { SITE_NAME } from "@/shared/brand";

export type ZipEntry = { bucket: BucketKind; key: string; path: string };

/**
 * Build bundles/{hash}.zip in the private bucket by streaming each R2 object into archiver
 * (store mode — PDFs don't compress) and the archive into a multipart upload. Nothing is
 * buffered whole in memory, and entries are opened one at a time (no idle sockets).
 */
export async function buildPackageZip(hash: string, entries: ZipEntry[], readme: string): Promise<{ key: string; size: number }> {
  const key = bundleKey(hash);
  const archive = new ZipArchive({ store: true });
  const body = new PassThrough();
  archive.pipe(body);

  const upload = new Upload({
    client: getS3(),
    params: { Bucket: bucketName("private"), Key: key, Body: body, ContentType: "application/zip", CacheControl: "private, no-store" },
    queueSize: 4,
    partSize: 8 * 1024 * 1024,
    leavePartsOnError: false,
  });

  let archiveError: unknown;
  archive.on("error", (err) => {
    archiveError = err;
    body.destroy(err);
  });
  const uploading = upload.done();

  try {
    const root = entries[0]?.path.split("/")[0] ?? SITE_NAME;
    for (const entry of entries) {
      const stream = await getObjectStream(entry.bucket, entry.key);
      const added = once(archive, "entry");
      archive.append(stream, { name: entry.path });
      await added;
      if (archiveError) throw archiveError;
    }
    archive.append(readme, { name: `${root}/README.txt` });
    await archive.finalize();
    await uploading;
  } catch (err) {
    archive.abort();
    await upload.abort().catch(() => undefined);
    throw err;
  }

  const head = await headObject("private", key);
  return { key, size: head?.size ?? archive.pointer() };
}
