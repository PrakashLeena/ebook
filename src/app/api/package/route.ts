import { Types } from "mongoose";
import { after } from "next/server";

import { connectDb } from "@/lib/db/connect";
import { Category, DownloadEvent, Resource, Subject } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env";
import { formatPrice } from "@/lib/format";
import { STREAM } from "@/shared/i18n/dictionary";
import type { Lang } from "@/shared/i18n/locales";
import { t } from "@/shared/i18n/ui";
import { bundleKey } from "@/lib/r2/keys";
import { headObject } from "@/lib/r2/objects";
import { presignGet } from "@/lib/r2/presign";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rejectCrossSite } from "@/lib/security/origin";
import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { checkPackageLimits, packageRequestSchema, type PackageRequest, yearBounds } from "@/lib/validation/package.schema";
import { buildPackageZip, type ZipEntry } from "@/lib/zip/buildPackage";
import { recordBundle } from "@/lib/zip/bundles";
import { acquireBuildLock, releaseBuildLock } from "@/lib/zip/lock";
import { asciiName, packageHash, splitFreePaid } from "@/lib/zip/packageHash";
import { FILE_PREFIX, SITE_NAME } from "@/shared/brand";
import { brandFileName } from "@/shared/i18n/labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUNDLE_URL_TTL = 300; // big ZIPs start slowly on mobile data
const MAX_BODY = 4 * 1024;
const PART_ORDER = ["part-1", "part-2", "part-3", "full", "marking-scheme", "answers"];

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Row = {
  _id: Types.ObjectId;
  subjectId: Types.ObjectId;
  year?: number | null;
  part: string;
  isPaid: boolean;
  priceCents?: number | null;
  title: { ta: string; en: string; si: string };
  fileName: string;
  sizeBytes: number;
  r2Key: string;
  bucket: "public" | "private";
  updatedAt: Date;
};

/** POST /api/package — year-range ZIP or custom package (docs/04-downloads.md §4). Free files only. */
export async function POST(request: Request) {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "Too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const parsed = packageRequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: "Invalid input" }, 400);
  const req = parsed.data;
  const lang: Lang = req.medium;
  const { from, to } = yearBounds(req)!;

  // Rate limit before Turnstile (don't let floods hit siteverify), then verify the human.
  const ip = clientIp(request.headers);
  const ipHash = hashIp(ip);
  const limited = await rateLimit("package", ipHash);
  if (!limited.ok) return tooManyRequests(lang, limited.retryAfter);
  const human = await verifyTurnstile({ token: req.turnstileToken, action: "package", ip });
  if (!human.ok) return json({ error: t(lang, "verifyHuman") }, 403);

  await connectDb();
  const resolved = await resolveResources(req, from, to);
  if (!resolved) return json({ error: "Not found" }, 404);
  const { rows, subjects, label } = resolved;

  const { free, paid } = splitFreePaid(rows);
  const skippedPaid = paid.map((r) => ({
    id: String(r._id),
    title: r.title[lang],
    price: r.priceCents ? formatPrice(r.priceCents, lang) : "",
  }));
  if (free.length === 0) return json({ fileCount: 0, sizeBytes: 0, skippedPaid });

  const limits = checkPackageLimits(free);
  if (!limits.ok) return json({ error: t(lang, "narrowRange"), reason: limits.reason }, 413);

  const sizeBytes = free.reduce((sum, r) => sum + r.sizeBytes, 0);
  const maxUpdatedAt = new Date(Math.max(...free.map((r) => new Date(r.updatedAt).getTime())));
  const zipName = `${label}_${from === to ? from : `${from}-${to}`}_${lang.toUpperCase()}`;
  const hash = packageHash(
    free.map((r) => String(r._id)),
    maxUpdatedAt,
    zipName,
  );
  const key = bundleKey(hash);

  const respond = async (cached: boolean) => {
    const url = await presignGet("private", key, { fileName: `${zipName}.zip`, ttlSeconds: BUNDLE_URL_TTL, contentType: "application/zip" });
    after(async () => {
      try {
        await DownloadEvent.insertMany(free.map((r) => ({ resourceId: r._id, ipHash, kind: "package" as const })));
      } catch (err) {
        console.error("package events failed", err instanceof Error ? err.message : err);
      }
    });
    return json({ url, fileCount: free.length, sizeBytes, skippedPaid, cached });
  };

  // 1. Already built → instant.
  if (await headObject("private", key)) return respond(true);

  // 2. Someone else is building the same package → wait for it.
  if (!(await acquireBuildLock(hash))) {
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      if (await headObject("private", key)) return respond(true);
    }
    return json({ error: t(lang, "errorGeneric") }, 503);
  }

  // 3. Build it.
  try {
    const subjectName = new Map(subjects.map((s) => [String(s._id), asciiName(s.names.en ?? "Subject")]));
    const order = new Map(subjects.map((s, i) => [String(s._id), i]));
    const entries: ZipEntry[] = [...free]
      .sort(
        (a, b) =>
          (order.get(String(a.subjectId)) ?? 0) - (order.get(String(b.subjectId)) ?? 0) ||
          (a.year ?? 0) - (b.year ?? 0) ||
          PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part),
      )
      .map((r) => ({
        bucket: r.bucket,
        key: r.r2Key,
        path: `${zipName}/${subjectName.get(String(r.subjectId)) ?? "Subject"}/${r.year ?? "undated"}/${brandFileName(r.fileName)}`,
      }));
    const readme = [
      `${SITE_NAME} — free past papers`,
      publicEnv.NEXT_PUBLIC_SITE_URL,
      `Generated: ${new Date().toISOString()}`,
      `Files: ${entries.length}`,
      "",
      "For personal study only. Copyright belongs to the Department of Examinations and the original authors.",
    ].join("\r\n");
    await buildPackageZip(hash, entries, readme);
    await recordBundle(hash, free.map((r) => String(r._id)));
  } finally {
    await releaseBuildLock(hash);
  }
  return respond(false);
}

/** Published resources for the request (both free and paid; split later), plus subjects + ZIP label. */
async function resolveResources(req: PackageRequest, from: number, to: number) {
  const years = from === to ? from : trusted({ $gte: from, $lte: to });
  const projection = {
    subjectId: 1,
    year: 1,
    part: 1,
    isPaid: 1,
    priceCents: 1,
    title: 1,
    fileName: 1,
    sizeBytes: 1,
    r2Key: 1,
    bucket: 1,
    updatedAt: 1,
  };

  if (req.kind === "range") {
    const subject = await Subject.findOne({ _id: new Types.ObjectId(req.subjectId), active: true }, { names: 1, level: 1 }).lean();
    if (!subject) return null;
    const rows = await Resource.find(
      {
        subjectId: subject._id,
        medium: req.medium,
        categoryId: new Types.ObjectId(req.categoryId),
        status: "published",
        year: years,
      },
      projection,
    ).lean<Row[]>();
    return { rows, subjects: [subject], label: `${FILE_PREFIX}_${subject.level.toUpperCase()}_${asciiName(subject.names.en ?? "Subject")}` };
  }

  // Custom package: only subjects of this level (and stream, for A/L) taught in this medium.
  const subjects = await Subject.find(
    {
      _id: trusted({ $in: req.subjectIds.map((id) => new Types.ObjectId(id)) }),
      level: req.level,
      mediums: req.medium,
      active: true,
      ...(req.level === "al" && req.stream ? { streams: req.stream } : {}),
    },
    { names: 1, order: 1 },
  )
    .sort({ order: 1 })
    .lean();
  if (subjects.length === 0) return null;

  const category = req.categoryId
    ? await Category.findOne({ _id: new Types.ObjectId(req.categoryId), active: true }, { _id: 1 }).lean()
    : await Category.findOne({ slug: "past-papers" }, { _id: 1 }).lean();
  if (!category) return null;

  const rows = await Resource.find(
    {
      subjectId: trusted({ $in: subjects.map((s) => s._id) }),
      medium: req.medium,
      categoryId: category._id,
      status: "published",
      year: years,
    },
    projection,
  ).lean<Row[]>();

  const scope = req.level === "al" && req.stream ? asciiName(STREAM[req.stream].en) : "Package";
  return { rows, subjects, label: `${FILE_PREFIX}_${req.level.toUpperCase()}_${scope}` };
}
