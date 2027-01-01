import { Types } from "mongoose";
import Link from "next/link";
import { z } from "zod";

import { ElabPdfList, type ElabPdfRow } from "@/components/admin/ElabPdfList";
import { ElabSwitches } from "@/components/admin/ElabSwitches";
import { ElabPracticeSyncAll } from "@/components/admin/ElabPracticeSyncAll";
import { ElabPracticeToggle } from "@/components/admin/ElabPracticeToggle";
import { elaborationPracticeStates } from "@/lib/admin/mcq";
import { buttonClass, filterBarClass, formatLkr, inputClass, PageTitle, Pagination, secondaryButtonClass, StatusBadge } from "@/components/admin/ui";
import { listWindow, loadAdminCatalog, PAGE_SIZE } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { objectId } from "@/lib/validation/common";
import { ELABORATIONS } from "@/shared/categories";
import { LANGS, LEVELS } from "@/shared/i18n/locales";

const TABS = {
  books: { label: "Elaboration Books", format: "html-notes" },
  videos: { label: "Elaboration Videos", format: "html-video" },
  pdfs: { label: "Elaboration PDFs", format: "pdf" }, // docs/19 T4: migrated elaboration books + new PDF uploads
} as const;
type Tab = keyof typeof TABS;

const filtersSchema = z.object({
  tab: z.enum(["books", "videos", "pdfs"]).catch("books"),
  medium: z.enum(LANGS).optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  subject: objectId.optional().catch(undefined),
  year: z.coerce.number().int().min(1990).max(2100).optional().catch(undefined),
});

const MEDIUM = { ta: "Tamil", si: "Sinhala", en: "English" } as const;
const minutes = (sec?: number | null) => (sec ? `${Math.max(1, Math.round(sec / 60))} min` : null);

/** /admin/elaborations — Elaboration Books (HTML notes) | Videos (HTML + audio), docs/15 P1.1 | PDFs (docs/19 T4). */
export default async function AdminElaborations({ searchParams }: PageProps<"/admin/elaborations">) {
  await requireAdminPage();
  const sp = await searchParams;
  const flat = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined]));
  const f = filtersSchema.parse(flat);
  const tab: Tab = f.tab;
  const { page, more, skip, limit } = listWindow(flat);

  await connectDb();
  const catalog = await loadAdminCatalog();
  const elab = catalog.categories.find((c) => c.slug === ELABORATIONS);
  const filter: Record<string, unknown> = {
    categoryId: elab ? new Types.ObjectId(elab.id) : new Types.ObjectId(),
    format: TABS[tab].format,
    status: trusted({ $ne: "archived" as const }),
    ...(f.medium ? { medium: f.medium } : {}),
    ...(f.level ? { level: f.level } : {}),
    ...(f.subject ? { subjectId: new Types.ObjectId(f.subject) } : {}),
    ...(f.year ? { year: f.year } : {}),
  };
  const [total, docs] = await Promise.all([
    Resource.countDocuments(filter),
    Resource.find(filter, { title: 1, customTitle: 1, medium: 1, level: 1, subjectId: 1, year: 1, grade: 1, status: 1, isPaid: 1, priceCents: 1, durationSec: 1, questionCount: 1, mobileKey: 1, pages: 1, pageCount: 1 })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);
  const subjectName = new Map(catalog.subjects.map((s) => [s.id, s.names.en]));
  const practice = tab === "pdfs" ? new Map<string, { status: "draft" | "published" }>() : await elaborationPracticeStates(docs.map((d) => String(d._id)));
  const practiceBlock = (d: (typeof docs)[number]) => (d.isPaid ? "Paid elaborations can't be shown in free MCQ Practice" : d.level === "grade" ? "Only A/L and O/L elaborations can be shown in MCQ Practice" : undefined);
  // PDFs: how many students still have access (delete is blocked while > 0).
  const buyers =
    tab === "pdfs" && docs.length > 0
      ? new Map(
          (
            await Entitlement.aggregate<{ _id: Types.ObjectId; n: number }>([
              { $match: { resourceId: { $in: docs.map((d) => d._id) }, revoked: false } },
              { $group: { _id: "$resourceId", n: { $sum: 1 } } },
            ])
          ).map((r) => [String(r._id), r.n]),
        )
      : new Map<string, number>();
  const metaOf = (d: (typeof docs)[number]) => [subjectName.get(String(d.subjectId)) ?? "?", d.year, d.grade ? `Grade ${d.grade}` : null, MEDIUM[d.medium]].filter(Boolean).join(" · ");
  const pdfRows: ElabPdfRow[] = docs.map((d) => ({
    id: String(d._id),
    title: d.customTitle?.en || d.title.en || "",
    meta: metaOf(d),
    status: d.status,
    isPaid: d.isPaid,
    priceCents: d.priceCents ?? null,
    pages: d.pageCount ?? d.pages ?? null,
    activeBuyers: buyers.get(String(d._id)) ?? 0,
    previewHref: `/api/admin/resources/${String(d._id)}/file`,
  }));
  const newHref = tab === "pdfs" ? `/admin/resources/new?category=${ELABORATIONS}` : `/admin/elaborations/new?tab=${tab}`;
  const kind = { books: "book", videos: "video", pdfs: "PDF" }[tab];
  const saved = flat.saved === "1";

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
      <PageTitle title="Elaborations">
        <Link href={newHref} className={buttonClass}>
          New {kind}
        </Link>
      </PageTitle>
      {saved ? <p className="mb-3 rounded-lg bg-free-tint p-2 text-sm text-free">Saved. The subject page, teaser and sitemap were refreshed.</p> : null}

      <nav aria-label="Elaboration type" className="mb-3 flex gap-1 rounded-xl bg-paper p-1">
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <Link
            key={t}
            href={`/admin/elaborations?tab=${t}`}
            aria-current={t === tab ? "page" : undefined}
            className={`flex-1 rounded-lg px-3 py-2 text-center text-sm font-bold ${t === tab ? "bg-card text-ink shadow-sm" : "text-ink-2"}`}
          >
            {TABS[t].label}
          </Link>
        ))}
      </nav>

      <form className={`${filterBarClass} grid grid-cols-2 gap-2 md:grid-cols-5`} method="get">
        <input type="hidden" name="tab" value={tab} />
        {select("medium", LANGS.map((l) => [l, MEDIUM[l]]), f.medium)}
        {select("level", LEVELS.map((l) => [l, l]), f.level)}
        {select(
          "subject",
          catalog.subjects.filter((s) => !f.level || s.level === f.level).map((s) => [s.id, `${s.names.en} (${s.level})`]),
          f.subject,
        )}
        <input name="year" type="number" placeholder="Year" defaultValue={f.year} className={inputClass} aria-label="year" />
        <button className={secondaryButtonClass}>Filter</button>
      </form>

      {docs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-ink-2">
          No {kind}s yet.{" "}
          <Link className="font-semibold underline" href={newHref}>
            Add one
          </Link>
        </p>
      ) : tab === "pdfs" ? (
        <ElabPdfList rows={pdfRows} />
      ) : (
        <>
        <ElabPracticeSyncAll items={docs.filter((d) => !practiceBlock(d) && !practice.get(String(d._id))).map((d) => ({ id: String(d._id), title: d.customTitle?.en || d.title.en || "" }))} />
        <ul className="flex flex-col gap-2">
          {docs.map((d) => {
            const id = String(d._id);
            const title = d.customTitle?.en || d.title.en || "";
            const meta = metaOf(d);
            const extra = [minutes(d.durationSec), d.questionCount ? `${d.questionCount} MCQs` : null, d.mobileKey ? "+ mobile page" : null].filter(Boolean).join(" · ");
            return (
              <li key={id} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold" title={title}>
                    {title}
                  </p>
                  <p className="truncate text-xs text-ink-2">{meta}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                    <StatusBadge status={d.status} />
                    {d.isPaid ? <b className="text-paid">{formatLkr(d.priceCents)}</b> : <b className="text-free">Free</b>}
                    {extra ? <span>{extra}</span> : null}
                  </p>
                </div>
                <ElabSwitches id={id} title={title} isPaid={d.isPaid} published={d.status === "published"} priceCents={d.priceCents ?? null} />
                <ElabPracticeToggle key={practice.get(id)?.status ?? "none"} id={id} title={title} state={practice.get(id)?.status ?? null} blocked={practiceBlock(d)} />
                <div className="flex gap-2">
                  <Link href={`/admin/elaborations/${id}`} className={secondaryButtonClass}>
                    Edit
                  </Link>
                  <Link href={`/admin/elaborations/${id}/preview`} className={secondaryButtonClass} prefetch={false}>
                    Preview
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
      <Pagination
        more={more}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        base="/admin/elaborations"
        query={{ tab, medium: f.medium, level: f.level, subject: f.subject, year: f.year ? String(f.year) : undefined }}
      />
    </div>
  );
}
