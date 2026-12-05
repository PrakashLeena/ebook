/**
 * Idempotent seed (docs/02-data-model.md §4).
 *
 *   npm run seed                     # insert anything missing; never overwrites existing rows
 *   npm run seed -- --force          # also overwrite names/fields from the code dictionary
 *   npm run seed -- --no-samples     # skip the sample resources
 *   npm run seed -- --remove-samples # delete every resource with sample:true (and its R2 file), then exit
 *   npm run seed -- --upload-samples # generate small labelled PDFs with pdf-lib and upload them to R2
 *
 * Existing rows are left alone by default so spellings fixed in /admin/dictionary survive a re-seed.
 */
import { createHash } from "node:crypto";

import { loadEnvConfig } from "@next/env";
import type { Model, Types } from "mongoose";

loadEnvConfig(process.cwd());

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const NO_SAMPLES = args.has("--no-samples");
const REMOVE_SAMPLES = args.has("--remove-samples");
const UPLOAD_SAMPLES = args.has("--upload-samples");

/** createdBy for seed-made resources (no users exist yet). */
const SEED_ACTOR_HEX = "000000000000000000000000";

type Outcome = "created" | "updated" | "unchanged";
type Tally = Record<Outcome, number>;
const tally = (): Tally => ({ created: 0, updated: 0, unchanged: 0 });

async function main() {
  // Imported after loadEnvConfig so .env.local is in process.env.
  const mongoose = (await import("mongoose")).default;
  const { connectDb, disconnectDb } = await import("@/lib/db/connect");
  const models = await import("@/lib/db/models");
  const dict = await import("@/lib/i18n/dictionary");
  const { generateLabels } = await import("@/lib/i18n/labels");
  const { serverEnv } = await import("@/lib/env");

  const { Category, DictionaryTerm, PackagePreset, Resource, Source, Subject } = models;

  const conn = await connectDb();
  console.log(`Connected to database "${conn.connection.name}"`);

  try {
    if (REMOVE_SAMPLES) {
      const { deleteObject } = await import("@/lib/r2/objects");
      let files = 0;
      for (const r of await Resource.find({ sample: true }, { bucket: 1, r2Key: 1 }).lean()) {
        if (r.r2Key.includes("/sample/")) continue; // placeholder key, never uploaded
        try {
          await deleteObject(r.bucket, r.r2Key);
          files++;
        } catch (err) {
          console.warn(`Could not delete ${r.r2Key}: ${err instanceof Error ? err.message : err}`);
        }
      }
      const { deletedCount } = await Resource.deleteMany({ sample: true });
      console.log(`Removed ${deletedCount} sample resources and ${files} R2 files.`);
      return;
    }

    // Make sure indexes exist (creates missing ones; never drops).
    for (const m of [Subject, Category, Source, Resource, PackagePreset, DictionaryTerm, models.Order, models.Entitlement, models.AuditLog, models.DownloadEvent] as Model<unknown>[]) {
      await m.createIndexes();
    }

    /** Create if missing; with --force, overwrite fields. Validators + hooks always run. */
    async function upsert<T>(model: Model<T>, filter: Record<string, unknown>, data: Record<string, unknown>, t: Tally) {
      const existing = await model.findOne(filter);
      let outcome: Outcome = "unchanged";
      if (!existing) {
        await model.create({ ...filter, ...data } as never);
        outcome = "created";
      } else if (FORCE) {
        existing.set(data);
        if (existing.isModified()) {
          await existing.save();
          outcome = "updated";
        }
      }
      t[outcome]++;
      return outcome;
    }

    const report = (label: string, t: Tally) =>
      console.log(`${label.padEnd(16)} created ${t.created}, updated ${t.updated}, unchanged ${t.unchanged}`);

    // ── Dictionary terms
    const tTerms = tally();
    for (const e of dict.dictionaryEntries()) {
      await upsert(DictionaryTerm, { group: e.group, key: e.key }, { value: e.value }, tTerms);
    }
    report("DictionaryTerm", tTerms);

    // ── Subjects
    const tSubjects = tally();
    const subjectIds = new Map<string, Types.ObjectId>();
    let order = 0;
    for (const s of dict.SUBJECTS) {
      await upsert(
        Subject,
        { level: s.level, slug: s.slug },
        {
          names: s.names,
          ...(s.shortNames ? { shortNames: s.shortNames } : {}),
          streams: s.streams ?? [],
          ...(s.primaryStream ? { primaryStream: s.primaryStream } : {}),
          grades: s.grades ?? [],
          ...(s.mediums ? { mediums: s.mediums } : {}),
          ...(s.group ? { group: s.group } : {}),
          order: order++,
          active: true,
        },
        tSubjects,
      );
    }
    for (const doc of await Subject.find({}, { level: 1, slug: 1 }).lean()) {
      subjectIds.set(dict.subjectKey(doc.level, doc.slug), doc._id);
    }
    report("Subject", tSubjects);

    // ── Categories
    const tCategories = tally();
    const categoryIds = new Map<string, Types.ObjectId>();
    for (const [i, c] of dict.CATEGORIES.entries()) {
      await upsert(
        Category,
        { slug: c.slug },
        {
          names: c.names,
          singular: c.singular,
          levels: c.levels,
          isDefault: c.isDefault ?? false,
          supportsYearRange: c.supportsYearRange ?? false,
          defaultPaid: c.defaultPaid ?? false,
          ...(c.defaultPriceCents ? { defaultPriceCents: c.defaultPriceCents } : {}),
          order: i,
          active: c.active ?? true,
        },
        tCategories,
      );
    }
    for (const doc of await Category.find({}, { slug: 1 }).lean()) categoryIds.set(doc.slug, doc._id);
    report("Category", tCategories);

    // ── Sources
    const tSources = tally();
    const sourceIds = new Map<string, Types.ObjectId>();
    for (const [i, s] of dict.SOURCES.entries()) {
      await upsert(
        Source,
        { slug: s.slug },
        {
          type: s.type,
          names: s.names,
          ...(s.shortNames ? { shortNames: s.shortNames } : {}),
          showAsGradeChip: s.showAsGradeChip ?? false,
          order: i,
          active: true,
        },
        tSources,
      );
    }
    for (const doc of await Source.find({}, { slug: 1 }).lean()) sourceIds.set(doc.slug, doc._id);
    report("Source", tSources);

    // ── Package presets
    const tPresets = tally();
    for (const [i, p] of dict.PRESETS.entries()) {
      const ids = p.subjectSlugs.map((slug) => {
        const id = subjectIds.get(dict.subjectKey(p.level, slug));
        if (!id) throw new Error(`Preset ${p.slug}: unknown subject ${p.level}:${slug}`);
        return id;
      });
      await upsert(
        PackagePreset,
        { slug: p.slug },
        { names: p.names, level: p.level, ...(p.stream ? { stream: p.stream } : {}), subjectIds: ids, order: i, active: true },
        tPresets,
      );
    }
    report("PackagePreset", tPresets);

    // ── Sample resources (published; placeholder keys until --upload-samples)
    if (!NO_SAMPLES) {
      const tSamples = tally();
      const samples = sampleSpecs();
      for (const spec of samples) {
        const subjectDef = dict.findSubject(spec.level, spec.subject);
        const categoryDef = dict.findCategory(spec.category);
        const sourceDef = spec.source ? dict.findSource(spec.source) : undefined;
        if (!subjectDef || !categoryDef || (spec.source && !sourceDef)) {
          throw new Error(`Sample refers to unknown dictionary entry: ${JSON.stringify(spec)}`);
        }
        const labels = generateLabels({
          level: spec.level,
          subject: { ...subjectDef.names, slug: subjectDef.slug },
          category: { singular: categoryDef.singular, slug: categoryDef.slug },
          year: spec.year,
          grade: spec.grade,
          term: spec.term,
          source: sourceDef && { ...sourceDef.names, slug: sourceDef.slug, isDoe: sourceDef.type === "doe" },
          part: spec.part,
          medium: spec.medium,
        });
        const sha256 = createHash("sha256").update(`sample:${labels.slug}`).digest("hex");
        // Elaborations live in the private bucket, free ones too (docs/14 R2: sign-in only).
        const isPrivate = Boolean(spec.paid) || spec.category === "elaborations";
        const r2Key = isPrivate
          ? `paid/sample/${labels.slug}.pdf`
          : [
              "free/sample",
              spec.level === "grade" ? `grade-${spec.grade}` : spec.level,
              spec.subject,
              spec.medium,
              spec.year ?? "undated",
              `${sha256.slice(0, 8)}-${spec.part}.pdf`,
            ].join("/");
        const title = spec.customTitle ?? labels.title;

        await upsert(
          Resource,
          { slug: labels.slug },
          {
            level: spec.level,
            subjectId: subjectIds.get(dict.subjectKey(spec.level, spec.subject)),
            medium: spec.medium,
            categoryId: categoryIds.get(spec.category),
            ...(spec.source ? { sourceId: sourceIds.get(spec.source) } : {}),
            ...(spec.year ? { year: spec.year } : {}),
            ...(spec.grade ? { grade: spec.grade } : {}),
            ...(spec.term ? { term: spec.term } : {}),
            part: spec.part,
            title,
            ...(spec.customTitle ? { customTitle: spec.customTitle } : {}),
            bucket: isPrivate ? "private" : "public",
            r2Key,
            fileName: labels.fileName,
            sizeBytes: 250_000 + (parseInt(sha256.slice(0, 4), 16) % 2_000_000),
            mime: "application/pdf",
            sha256,
            pages: 8 + (parseInt(sha256.slice(4, 6), 16) % 16),
            isPaid: Boolean(spec.paid),
            // Paid samples are placeholders like their r2Key: marked page-ready only so they can be
            // published (store, book page, checkout — CI's layout matrix needs them). No real pages exist.
            ...(spec.paid ? { priceCents: spec.paid.priceCents } : {}),
            ...(isPrivate ? { pagesReady: true } : {}),
            ...(spec.category === "elaborations" ? { format: "pdf" } : {}),
            status: "published",
            publishedAt: new Date(),
            createdBy: new mongoose.Types.ObjectId(SEED_ACTOR_HEX),
            sample: true,
          },
          tSamples,
        );
      }
      report("Sample Resource", tSamples);
    }

    // ── Real sample PDFs in R2 (replaces placeholder keys / sizes / hashes)
    if (UPLOAD_SAMPLES) {
      const { freeKey, paidKey } = await import("@/lib/r2/keys");
      const { deleteObject, headObject, IMMUTABLE_CACHE, putObject } = await import("@/lib/r2/objects");
      const subjectSlugById = new Map([...subjectIds].map(([key, id]) => [String(id), key.split(":")[1]]));
      const tUpload = tally();
      for (const doc of await Resource.find({ sample: true })) {
        const id = String(doc._id);
        const pages = doc.part === "marking-scheme" || doc.part === "answers" || !doc.year ? 2 : 1;
        const bytes = await samplePdf(doc.title.en ?? doc.slug, doc.medium, doc.isPaid, pages);
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        const bucket = doc.isPaid ? ("private" as const) : ("public" as const);
        const key = doc.isPaid
          ? paidKey(id, sha256)
          : freeKey({
              level: doc.level,
              subjectSlug: subjectSlugById.get(String(doc.subjectId))!,
              medium: doc.medium,
              year: doc.year ?? undefined,
              grade: doc.grade ?? undefined,
              sha256,
              part: doc.part,
            });

        if (doc.r2Key === key && doc.sha256 === sha256 && (await headObject(bucket, key))) {
          tUpload.unchanged++;
          continue;
        }
        await putObject(bucket, key, bytes, {
          contentType: "application/pdf",
          cacheControl: bucket === "public" ? IMMUTABLE_CACHE : "private, no-store",
        });
        if (doc.r2Key !== key && !doc.r2Key.includes("/sample/")) {
          await deleteObject(doc.bucket, doc.r2Key).catch(() => undefined);
        }
        doc.set({ bucket, r2Key: key, sha256, sizeBytes: bytes.length, pages });
        await doc.save();
        tUpload.updated++;
      }
      report("Uploaded PDFs", tUpload);
    }

    // ── Promote ADMIN_EMAILS (Better Auth "user" collection — exists from Phase 4)
    const adminEmails = serverEnv().ADMIN_EMAILS;
    const db = conn.connection.db;
    if (adminEmails.length > 0 && db) {
      const exists = (await db.listCollections({ name: "user" }).toArray()).length > 0;
      if (exists) {
        const res = await db.collection("user").updateMany({ email: { $in: adminEmails } }, { $set: { role: "ADMIN" } });
        console.log(`Admins: ${res.modifiedCount} promoted (${adminEmails.length} listed in ADMIN_EMAILS)`);
      } else {
        console.log("Admins: no user collection yet (sign in once after Phase 4, then re-run).");
      }
    }
  } finally {
    await disconnectDb();
  }
}

type SampleSpec = {
  level: "al" | "ol" | "grade";
  subject: string;
  category: string;
  source?: string;
  year?: number;
  grade?: number;
  term?: 1 | 2 | 3;
  part: "full" | "marking-scheme" | "answers";
  medium: "ta" | "en" | "si";
  paid?: { priceCents: number };
  customTitle?: { en: string; si: string; ta: string };
};

/**
 * 21 free samples (A/L Physics 2021–2023 + ICT, O/L Maths, Grade 7 Maths — all three mediums)
 * , 2 PAID English elaborations (2023 MCQ answers + an elaboration book) and 1 FREE Tamil elaboration (2022).
 */
function sampleSpecs(): SampleSpec[] {
  const out: SampleSpec[] = [];
  for (const medium of ["ta", "en", "si"] as const) {
    out.push(
      { level: "al", subject: "physics", category: "past-papers", source: "doe", year: 2023, part: "full", medium },
      { level: "al", subject: "physics", category: "past-papers", source: "doe", year: 2023, part: "marking-scheme", medium },
      { level: "al", subject: "physics", category: "past-papers", source: "doe", year: 2022, part: "full", medium },
      { level: "al", subject: "physics", category: "past-papers", source: "doe", year: 2021, part: "full", medium },
      { level: "al", subject: "ict", category: "past-papers", source: "doe", year: 2022, part: "full", medium },
      { level: "ol", subject: "maths", category: "past-papers", source: "doe", year: 2023, part: "full", medium },
      {
        level: "grade",
        subject: "maths",
        category: "term-papers",
        source: "western-province",
        grade: 7,
        term: 2,
        year: 2024,
        part: "full",
        medium,
      },
    );
  }
  out.push(
    {
      // Was a paid "past-papers / answers" item; past papers are always free now (docs/13 B1).
      level: "al",
      subject: "physics",
      category: "elaborations",
      source: "doe",
      year: 2023,
      part: "full",
      medium: "en",
      paid: { priceCents: 35_000 },
      customTitle: {
        en: "2023 A/L Physics MCQ Answers & Explanations (Special)",
        si: "2023 උසස් පෙළ භෞතික විද්‍යාව MCQ පිළිතුරු සහ පැහැදිලි කිරීම් (විශේෂ)",
        ta: "2023 உயர் தரம் பௌதிகவியல் MCQ விடைகளும் விளக்கங்களும் (சிறப்பு)",
      },
    },
    {
      level: "al",
      subject: "physics",
      category: "elaborations",
      part: "full",
      medium: "en",
      paid: { priceCents: 50_000 },
      customTitle: {
        en: "A/L Physics Elaboration Book: Mechanics (Sample)",
        si: "උසස් පෙළ භෞතික විද්‍යාව විවරණ පොත: යාන්ත්‍ර විද්‍යාව (නියැදිය)",
        ta: "உயர் தரம் பௌதிகவியல் விளக்க நூல்: பொறிமுறை (மாதிரி)",
      },
    },
    // A FREE elaboration (sign-in, then Open — docs/14 R2).
    { level: "al", subject: "physics", category: "elaborations", source: "doe", year: 2022, part: "full", medium: "ta" },
  );
  return out;
}

const MEDIUM_NAME = { ta: "Tamil", en: "English", si: "Sinhala" } as const;

/** Small, deterministic, clearly labelled PDF (same input → same bytes → same sha256 → same key). */
async function samplePdf(title: string, medium: "ta" | "en" | "si", paid: boolean, pages: number): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const safe = (s: string) => s.replace(/[^\x20-\x7E–]/g, "?");
  const doc = await PDFDocument.create();
  const fixed = new Date("2026-01-01T00:00:00Z");
  doc.setCreationDate(fixed);
  doc.setModificationDate(fixed);
  doc.setProducer("SL Book seed");
  doc.setCreator("SL Book seed");
  doc.setTitle(safe(title));
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  // Greedy word wrap for the title.
  const lines: string[] = [];
  for (const word of safe(title).split(" ")) {
    const last = lines.at(-1);
    if (last && bold.widthOfTextAtSize(`${last} ${word}`, 20) < 480) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }

  for (let p = 1; p <= pages; p++) {
    const page = doc.addPage([595, 842]); // A4
    const red = rgb(0.78, 0.22, 0.18);
    page.drawRectangle({ x: 40, y: 40, width: 2, height: 762, color: red });
    page.drawText("SAMPLE FILE - SL Book test download", { x: 60, y: 780, size: 11, font: regular, color: red });
    lines.forEach((line, i) => page.drawText(line, { x: 60, y: 730 - i * 26, size: 20, font: bold, color: rgb(0.11, 0.16, 0.29) }));
    const y = 730 - lines.length * 26 - 20;
    page.drawText(`Medium: ${MEDIUM_NAME[medium]}`, { x: 60, y, size: 13, font: regular });
    page.drawText(paid ? "Paid sample (private bucket)" : "Free sample (public bucket)", { x: 60, y: y - 20, size: 13, font: regular });
    page.drawText(`Page ${p} of ${pages}`, { x: 60, y: y - 40, size: 13, font: regular });
  }
  return doc.save();
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
