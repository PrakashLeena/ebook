import { Types } from "mongoose";
import Link from "next/link";
import { z } from "zod";

import { DeleteFailures } from "@/components/admin/DeleteFailures";
import { ResourceTable } from "@/components/admin/ResourceTable";
import { buttonClass, filterBarClass, formatLkr, inputClass, PageTitle, Pagination, secondaryButtonClass } from "@/components/admin/ui";
import { listWindow, loadAdminCatalog, PAGE_SIZE } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { STREAM } from "@/shared/i18n/dictionary";
import { LANGS, LEVELS, RESOURCE_STATUSES, STREAMS } from "@/shared/i18n/locales";
import { objectId } from "@/lib/validation/common";

const filtersSchema = z.object({
  medium: z.enum(LANGS).optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  stream: z.enum(STREAMS).optional().catch(undefined),
  subject: objectId.optional().catch(undefined),
  category: objectId.optional().catch(undefined),
  year: z.coerce.number().int().min(1990).max(2100).optional().catch(undefined),
  status: z.enum(RESOURCE_STATUSES).optional().catch(undefined),
  paid: z.enum(["free", "paid"]).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
});

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** /admin/resources — filters (medium, level, stream, subject, category, year, status, paid) + bulk actions. */
export default async function AdminResources({ searchParams }: PageProps<"/admin/resources">) {
  await requireAdminPage();
  const sp = await searchParams;
  const flat = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined]));
  const f = filtersSchema.parse(flat);
  const { page, more, skip, limit } = listWindow(flat);

  await connectDb();
  const catalog = await loadAdminCatalog();
  const streamSubjectIds = f.stream
    ? catalog.subjects.filter((s) => s.level === "al" && s.streams.includes(f.stream!)).map((s) => new Types.ObjectId(s.id))
    : null;

  const filter: Record<string, unknown> = {
    ...(f.medium ? { medium: f.medium } : {}),
    ...(f.level ? { level: f.level } : {}),
    ...(f.subject ? { subjectId: new Types.ObjectId(f.subject) } : streamSubjectIds ? { subjectId: trusted({ $in: streamSubjectIds }) } : {}),
    ...(f.category ? { categoryId: new Types.ObjectId(f.category) } : {}),
    ...(f.year ? { year: f.year } : {}),
    ...(f.status ? { status: f.status } : { status: trusted({ $ne: "archived" }) }),
    ...(f.paid ? { isPaid: f.paid === "paid" } : {}),
    ...(f.q ? { slug: new RegExp(escapeRegex(f.q.toLowerCase().replace(/\s+/g, "-"))) } : {}),
  };

  const [total, docs, failedDeletes] = await Promise.all([
    Resource.countDocuments(filter),
    Resource.find(filter, { title: 1, medium: 1, level: 1, subjectId: 1, categoryId: 1, year: 1, part: 1, status: 1, isPaid: 1, priceCents: 1, downloadCount: 1, bucket: 1, format: 1, needsCompression: 1, previewPrefix: 1 })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Resource.find({ deleteError: trusted({ $exists: true }) }, { title: 1, deleteError: 1, deleteFailedAt: 1 }).sort({ deleteFailedAt: -1 }).limit(20).lean(),
  ]);
  const subjectName = new Map(catalog.subjects.map((s) => [s.id, s.names.en]));
  const categoryName = new Map(catalog.categories.map((c) => [c.id, c.names.en]));

  const rows = docs.map((d) => ({
    id: String(d._id),
    title: d.title.en ?? "",
    medium: d.medium,
    level: d.level,
    subject: subjectName.get(String(d.subjectId)) ?? "?",
    category: categoryName.get(String(d.categoryId)) ?? "?",
    year: d.year ?? undefined,
    part: d.part,
    status: d.status,
    price: d.isPaid ? formatLkr(d.priceCents) : "",
    isPaid: d.isPaid,
    priceCents: d.isPaid ? (d.priceCents ?? undefined) : undefined,
    downloads: d.downloadCount,
    compressing: !d.isPaid && d.bucket === "public" && d.format === "pdf" && (d.needsCompression === true || !d.previewPrefix),
  }));

  const select = (name: string, options: [string, string][], value?: string | number) => (
    <select name={name} defaultValue={value ?? ""} className={inputClass} aria-label={name}>
      <option value="">{`Any ${name}`}</option>
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );

  return (
    <div>
      <PageTitle title="Resources">
        <Link href="/admin/resources/new" className={buttonClass}>
          Upload one
        </Link>
        <Link href="/admin/bulk-upload" className={secondaryButtonClass}>
          Bulk upload
        </Link>
      </PageTitle>

      <form className={`${filterBarClass} grid grid-cols-2 gap-2 md:grid-cols-5`} method="get">
        {select("medium", LANGS.map((l) => [l, l]), f.medium)}
        {select("level", LEVELS.map((l) => [l, l]), f.level)}
        {select("stream", STREAMS.map((s) => [s, STREAM[s].en]), f.stream)}
        {select(
          "subject",
          catalog.subjects.filter((s) => !f.level || s.level === f.level).map((s) => [s.id, `${s.names.en} (${s.level})`]),
          f.subject,
        )}
        {select("category", catalog.categories.map((c) => [c.id, c.names.en]), f.category)}
        <input name="year" type="number" placeholder="Year" defaultValue={f.year} className={inputClass} />
        {select("status", RESOURCE_STATUSES.map((s) => [s, s]), f.status)}
        {select("paid", [["free", "Free"], ["paid", "Paid"]], f.paid)}
        <input name="q" placeholder="Search slug" defaultValue={f.q} className={inputClass} />
        <button className={buttonClass}>Filter</button>
      </form>

      <DeleteFailures
        items={failedDeletes.map((d) => ({ id: String(d._id), title: d.title.en ?? "", error: d.deleteError ?? "", at: d.deleteFailedAt?.toISOString() }))}
      />
      <ResourceTable rows={rows} elaborations={catalog.categories.find((c) => c.id === f.category)?.slug === "elaborations"} />
      <Pagination more={more} page={page} total={total} pageSize={PAGE_SIZE} base="/admin/resources" query={{ ...f, year: f.year ? String(f.year) : undefined } as Record<string, string | undefined>} />
    </div>
  );
}
