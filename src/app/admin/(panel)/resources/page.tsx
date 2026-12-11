import { Types } from "mongoose";
import Link from "next/link";
import { z } from "zod";

import { DeleteFailures } from "@/components/admin/DeleteFailures";
import { type ResourceGroup, ResourceTable, type ResourceTableRow } from "@/components/admin/ResourceTable";
import { buttonClass, filterBarClass, formatLkr, inputClass, PageTitle, Pagination, secondaryButtonClass } from "@/components/admin/ui";
import { GROUP_ROWS, GROUP_ROWS_MORE, openGroups, orderGroups, parseOpen, sortGroupRows, toggledOpen } from "@/lib/admin/resourceGroups";
import { listWindow, loadAdminCatalog, PAGE_SIZE } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { NON_PAPER_PARTS } from "@/shared/papers";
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
  view: z.enum(["flat"]).optional().catch(undefined),
});

/** The fields of a resource the table needs (what PROJECTION selects). */
type DocRow = {
  _id: unknown;
  title: { en?: string | null };
  medium: string;
  level: string;
  subjectId: unknown;
  categoryId: unknown;
  year?: number | null;
  part: string;
  status: string;
  isPaid: boolean;
  priceCents?: number | null;
  downloadCount: number;
  bucket?: string | null;
  format?: string | null;
  needsCompression?: boolean | null;
  previewPrefix?: string | null;
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * /admin/resources — filters (medium, level, stream, subject, category, year, status, paid, title) in the URL +
 * bulk actions. Default view: one section per subject (docs/20 U7); `?view=flat` is the old long list.
 */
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
    ...(f.q ? { "title.en": new RegExp(escapeRegex(f.q), "i") } : {}),
  };

  const subjectName = new Map(catalog.subjects.map((s) => [s.id, s.names.en]));
  const subjectLevel = new Map(catalog.subjects.map((s) => [s.id, s.level as string]));
  const categoryName = new Map(catalog.categories.map((c) => [c.id, c.names.en]));
  const PROJECTION = { title: 1, medium: 1, level: 1, subjectId: 1, categoryId: 1, year: 1, part: 1, status: 1, isPaid: 1, priceCents: 1, downloadCount: 1, bucket: 1, format: 1, needsCompression: 1, previewPrefix: 1 };
  const toRow = (d: DocRow): ResourceTableRow => ({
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
  });
  const failedDeletesP = Resource.find({ deleteError: trusted({ $exists: true }) }, { title: 1, deleteError: 1, deleteFailedAt: 1 }).sort({ deleteFailedAt: -1 }).limit(20).lean();

  const grouped = f.view !== "flat";
  const query: Record<string, string | undefined> = { ...f, year: f.year ? String(f.year) : undefined } as Record<string, string | undefined>;
  const hrefWith = (extra: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(Object.entries({ ...query, ...extra }).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
    if ("open" in extra && extra.open === "") sp.set("open", "");
    return `/admin/resources?${sp.toString()}`;
  };

  let total = 0;
  let rows: ResourceTableRow[] = [];
  let groups: ResourceGroup[] | undefined;
  let failedDeletes: Awaited<typeof failedDeletesP>;

  if (grouped) {
    // One aggregate for the section headers (uses the subject/medium/category/status/year index); rows only for open sections.
    const counts = await Resource.aggregate<{ _id: Types.ObjectId; total: number; papers: number }>([
      { $match: filter },
      { $group: { _id: "$subjectId", total: { $sum: 1 }, papers: { $sum: { $cond: [{ $in: ["$part", trusted([...NON_PAPER_PARTS])] }, 0, 1] } } } },
    ]);
    const metas = orderGroups(
      counts.map((c) => ({ id: String(c._id), name: subjectName.get(String(c._id)) ?? "Unknown subject", level: subjectLevel.get(String(c._id)) ?? "", total: c.total, papers: c.papers })),
    );
    const allIds = metas.map((m) => m.id);
    const explicit = parseOpen(typeof flat.open === "string" ? flat.open : undefined);
    const open = openGroups(allIds, explicit);
    const showMore = typeof flat.gmore === "string" ? flat.gmore : undefined;
    const loaded = await Promise.all(
      metas.map(async (m) => {
        if (!open.has(m.id)) return [] as ResourceTableRow[];
        const limit = showMore === m.id ? GROUP_ROWS_MORE : GROUP_ROWS;
        const docs = await Resource.find({ ...filter, subjectId: new Types.ObjectId(m.id) }, PROJECTION).sort({ year: -1, _id: 1 }).limit(limit).lean();
        return sortGroupRows(docs.map(toRow));
      }),
    );
    total = metas.reduce((n, m) => n + m.total, 0);
    groups = metas.map((m, i) => ({
      id: m.id,
      label: m.name,
      level: m.level,
      papers: m.papers,
      total: m.total,
      open: open.has(m.id),
      toggleHref: hrefWith({ open: toggledOpen(allIds, explicit, m.id).join(","), gmore: undefined }),
      rows: loaded[i]!,
      moreHref: open.has(m.id) && loaded[i]!.length < m.total && showMore !== m.id ? hrefWith({ open: allIds.filter((x) => open.has(x)).join(","), gmore: m.id }) : undefined,
    }));
    failedDeletes = await failedDeletesP;
  } else {
    const [count, docs, failed] = await Promise.all([
      Resource.countDocuments(filter),
      Resource.find(filter, PROJECTION).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      failedDeletesP,
    ]);
    total = count;
    rows = docs.map(toRow);
    failedDeletes = failed;
  }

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
        <input name="q" type="search" placeholder="Search title" aria-label="Search title" defaultValue={f.q} className={inputClass} />
        {f.view ? <input type="hidden" name="view" value={f.view} /> : null}
        <button className={buttonClass}>Filter</button>
      </form>

      <p className="mb-2 flex flex-wrap items-center gap-2 text-sm" data-view-toggle>
        <Link href={hrefWith({ view: undefined, open: undefined, gmore: undefined, page: undefined, more: undefined })} aria-current={grouped ? "true" : undefined} className={grouped ? buttonClass : secondaryButtonClass}>
          Grouped by subject
        </Link>
        <Link href={hrefWith({ view: "flat", open: undefined, gmore: undefined })} aria-current={grouped ? undefined : "true"} className={grouped ? secondaryButtonClass : buttonClass}>
          Flat list
        </Link>
        <span className="text-ink-2">{grouped ? `${groups?.length ?? 0} subject${groups?.length === 1 ? "" : "s"} · ${total} files` : `${total} files`}</span>
      </p>

      <DeleteFailures
        items={failedDeletes.map((d) => ({ id: String(d._id), title: d.title.en ?? "", error: d.deleteError ?? "", at: d.deleteFailedAt?.toISOString() }))}
      />
      <ResourceTable rows={rows} groups={groups} elaborations={catalog.categories.find((c) => c.id === f.category)?.slug === "elaborations"} />
      {grouped ? null : <Pagination more={more} page={page} total={total} pageSize={PAGE_SIZE} base="/admin/resources" query={query} />}
    </div>
  );
}
