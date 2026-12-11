"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { parseFileName } from "@/lib/admin/filenameParser";
import type { LabelDictionaryData } from "@/lib/admin/labelDictionary";
import type { AdminCatalog } from "@/lib/admin/queries";
import { DEFAULT_ELAB_PRICE_CENTS, ELABORATIONS, isAlwaysFreeCategory } from "@/shared/categories";
import { STREAM } from "@/shared/i18n/dictionary";
import { generateLabels } from "@/shared/i18n/labels";
import { LANGS, type Lang, type Level, LEVELS, PARTS, type Part, STREAMS, type Stream, type Term } from "@/shared/i18n/locales";
import { BULK_MAX } from "@/lib/validation/admin.schema";

import { adminApi, describeError } from "./adminApi";
import { BulkElaborations } from "./BulkElaborations";
import { buttonClass, Field, inputClass, TableWrap } from "./ui";
import { uploadThumbnail } from "./thumbnail";
import { findDuplicates, formatMb, sha256File, type UploadRef, uploadPdf } from "./upload";

type Row = {
  key: string;
  file: File;
  year?: number;
  grade?: number;
  term?: Term;
  part: Part;
  state: "ready" | "hashing" | "uploading" | "uploaded" | "created" | "error";
  progress: number;
  upload?: UploadRef;
  duplicate?: boolean;
  message?: string;
};

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear + 1 - 1995 + 1 }, (_, i) => thisYear + 1 - i);
const PARALLEL = 3;

/** docs/07-admin.md §3: shared metadata → drop up to 50 PDFs → fix rows → upload (3 at a time) → create. */
export function BulkUpload({ catalog, dict }: { catalog: AdminCatalog; dict: LabelDictionaryData }) {
  const pastPapers = catalog.categories.find((c) => c.slug === "past-papers");
  const doe = catalog.sources.find((s) => s.type === "doe");

  const [medium, setMedium] = useState<Lang>("en");
  const [level, setLevel] = useState<Level>("al");
  const [stream, setStream] = useState<Stream | "">("");
  const [subjectId, setSubjectId] = useState("");
  const [categoryId, setCategoryId] = useState(pastPapers?.id ?? "");
  const [sourceId, setSourceId] = useState(doe?.id ?? "");
  const [isPaid, setIsPaid] = useState(false);
  const [price, setPrice] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const subjects = catalog.subjects.filter(
    (s) => s.active && s.level === level && s.mediums.includes(medium) && (level !== "al" || !stream || s.streams.includes(stream)),
  );
  const subject = catalog.subjects.find((s) => s.id === subjectId);
  const categories = catalog.categories.filter(
    (c) => c.active && c.levels.includes(level) && (c.subjectIds.length === 0 || (subject && c.subjectIds.includes(subject.id))),
  );
  const category = catalog.categories.find((c) => c.id === categoryId);
  const source = catalog.sources.find((s) => s.id === sourceId);
  /** docs/20 U3: Elaborations take HTML (+ mobile + audio) groups, created as Draft / Paid at the default price. */
  const isElab = category?.slug === ELABORATIONS;
  const usesGrade = level === "grade" || (level === "ol" && category?.slug === "term-papers");

  const labelDict = useMemo(() => ({ ...dict, grade: (g: number) => dict.grade[g] ?? dict.grade[6] }), [dict]);
  const titleFor = (r: Row) =>
    subject && category
      ? generateLabels(
          {
            level,
            subject: { ...subject.names, slug: subject.slug },
            category: { singular: category.singular, slug: category.slug },
            year: r.year,
            grade: r.grade,
            term: r.term,
            source: source && { ...source.names, slug: source.slug, isDoe: source.type === "doe" },
            part: r.part,
            medium,
          },
          labelDict,
        ).title.en
      : "";

  const patch = (key: string, p: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...p } : r)));

  function addFiles(list: FileList | null) {
    if (!list) return;
    const files = [...list].filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    setRows((prev) => {
      const room = BULK_MAX - prev.length;
      const added = files.slice(0, room).map((file, i): Row => {
        const p = parseFileName(file.name);
        return {
          key: `${Date.now()}-${i}-${file.name}`,
          file,
          year: p.year,
          term: p.term,
          grade: level === "ol" && category?.slug === "term-papers" ? 11 : undefined,
          part: p.part ?? "full",
          state: "ready",
          progress: 0,
        };
      });
      if (files.length > room) setMessage(`Only ${BULK_MAX} files per batch — ${files.length - room} skipped.`);
      return [...prev, ...added];
    });
  }

  async function uploadOne(r: Row): Promise<Row> {
    try {
      patch(r.key, { state: "hashing", message: undefined });
      const sha = await sha256File(r.file);
      const dup = (await findDuplicates(sha, medium)).length > 0;
      patch(r.key, { state: "uploading", duplicate: dup });
      const upload = await uploadPdf(r.file, sha, (progress) => patch(r.key, { progress }));
      const next = { ...r, state: "uploaded" as const, upload, duplicate: dup, progress: 1 };
      patch(r.key, next);
      return next;
    } catch (err) {
      const next = { ...r, state: "error" as const, message: err instanceof Error ? err.message : "Upload failed" };
      patch(r.key, next);
      return next;
    }
  }

  async function run() {
    setMessage(null);
    if (!subjectId || !categoryId) return setMessage("Choose a subject and category first.");
    const paid = isPaid && !isAlwaysFreeCategory(category?.slug);
    const priceCents = paid ? Math.round(Number(price) * 100) : undefined;
    if (paid && !(priceCents && priceCents >= 100)) return setMessage("Enter a price.");
    setBusy(true);

    // Upload whatever isn't uploaded yet, PARALLEL at a time.
    const queue = rows.filter((r) => r.state !== "created");
    const done: Row[] = [];
    let next = 0;
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        while (next < queue.length) {
          const r = queue[next++];
          done.push(r.upload ? r : await uploadOne(r));
        }
      }),
    );

    const ready = done.filter((r) => r.upload);
    if (ready.length === 0) {
      setBusy(false);
      return setMessage("Nothing uploaded.");
    }
    const res = await adminApi<{ created: { index: number; id: string; title: string; warning?: string }[]; failed: { index: number; error: string }[] }>(
      "POST",
      "/api/admin/resources/bulk",
      {
        shared: { medium, level, subjectId, categoryId, ...(sourceId ? { sourceId } : {}), isPaid: paid, ...(priceCents ? { priceCents } : {}), status },
        rows: ready.map((r) => ({
          ...(r.year ? { year: r.year } : {}),
          ...(r.grade ? { grade: r.grade } : {}),
          ...(r.term ? { term: r.term } : {}),
          part: r.part,
          upload: r.upload,
        })),
      },
    );
    if (!res.ok) {
      setBusy(false);
      return setMessage(describeError(res));
    }
    res.data.created.forEach((c) => patch(ready[c.index].key, { state: "created", message: c.id }));
    const unbranded = res.data.created.filter((c) => c.warning).length;
    res.data.failed.forEach((f) => patch(ready[f.index].key, { state: "error", message: f.error, upload: undefined }));

    // Keep page-1 previews for books and other resources; free past papers use PaperCover.
    let thumbFailures = 0;
    const needsPagePreview = paid || category?.slug !== "past-papers";
    if (needsPagePreview) {
      for (const [i, c] of res.data.created.entries()) {
        setMessage(`Making page-1 previews… ${i + 1}/${res.data.created.length}`);
        if (await uploadThumbnail(c.id, ready[c.index].file)) thumbFailures++;
      }
    }
    setBusy(false);
    setMessage(
      `Created ${res.data.created.length} resource(s)${res.data.failed.length ? `, ${res.data.failed.length} failed` : ""}.` +
        (thumbFailures ? ` ${thumbFailures} preview image(s) failed — run npm run thumbs:backfill.` : "") +
        (unbranded ? ` ${unbranded} PDF(s) are encrypted or unreadable — published without the website line.` : ""),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-1 gap-3 rounded-xl border border-line p-3 md:grid-cols-4">
        <h2 className="text-xs font-bold text-ink-2 uppercase md:col-span-4">1. Shared metadata</h2>
        <Field label="Medium">
          <select className={inputClass} value={medium} onChange={(e) => setMedium(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Level">
          <select
            className={inputClass}
            value={level}
            onChange={(e) => {
              setLevel(e.target.value as Level);
              setSubjectId("");
            }}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {level === "al" ? (
          <Field label="Stream (filter)">
            <select className={inputClass} value={stream} onChange={(e) => setStream(e.target.value as Stream | "")}>
              <option value="">All</option>
              {STREAMS.map((s) => (
                <option key={s} value={s}>
                  {STREAM[s].en}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Subject">
          <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Choose…</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.names.en}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Category">
          <select className={inputClass} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.names.en}
              </option>
            ))}
          </select>
        </Field>
        {isElab ? null : (
        <Field label="Source">
          <select className={inputClass} value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
            <option value="">None</option>
            {catalog.sources
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.names.en}
                </option>
              ))}
          </select>
        </Field>
        )}
        {isElab ? null : (
        <Field label="Pricing">
          {isAlwaysFreeCategory(category?.slug) ? (
            <span className="text-sm text-ink-2">Always free (paper category)</span>
          ) : (
            <span className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-sm font-semibold">
                <input type="checkbox" checked={isPaid} onChange={(e) => setIsPaid(e.target.checked)} /> Paid
              </label>
              {isPaid ? <input className={inputClass} type="number" min={1} placeholder="Rs." value={price} onChange={(e) => setPrice(e.target.value)} /> : null}
            </span>
          )}
        </Field>
        )}
        {isElab ? null : (
        <Field label="Create as">
          <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published")}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </Field>
        )}
      </section>

      {isElab ? (
        <BulkElaborations
          medium={medium}
          level={level}
          subjectId={subjectId}
          categoryId={categoryId}
          defaultPriceCents={category?.defaultPriceCents ?? DEFAULT_ELAB_PRICE_CENTS}
        />
      ) : (
      <>
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line p-5 text-center text-sm text-ink-2">
        <FileUp aria-hidden size={22} />
        2. Choose up to {BULK_MAX} PDFs — year and part are read from the file names (e.g. physics_2022_p1.pdf, physics_2022_ms.pdf)
        <input type="file" accept="application/pdf" multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
      </label>

      {rows.length > 0 ? (
        <section>
          <h2 className="mb-2 text-xs font-bold text-ink-2 uppercase">3. Check each row</h2>
          <TableWrap>
            <thead>
              <tr>
                <th>File</th>
                <th>Year</th>
                {usesGrade ? <th>Grade</th> : null}
                <th>Term</th>
                <th>Part</th>
                <th>Title (EN)</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const locked = r.state === "created" || busy;
                return (
                  <tr key={r.key} data-file={r.file.name}>
                    <td className="max-w-[180px] break-all">
                      {r.file.name}
                      <small className="block text-ink-2">{formatMb(r.file.size)}</small>
                    </td>
                    <td>
                      <select aria-label="Year" disabled={locked} className={inputClass} value={r.year ?? ""} onChange={(e) => patch(r.key, { year: e.target.value ? Number(e.target.value) : undefined })}>
                        <option value="">—</option>
                        {YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </td>
                    {usesGrade ? (
                      <td>
                        <select aria-label="Grade" disabled={locked} className={inputClass} value={r.grade ?? ""} onChange={(e) => patch(r.key, { grade: e.target.value ? Number(e.target.value) : undefined })}>
                          <option value="">—</option>
                          {(level === "ol" ? [11] : [6, 7, 8, 9, 10]).map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </td>
                    ) : null}
                    <td>
                      <select aria-label="Term" disabled={locked} className={inputClass} value={r.term ?? ""} onChange={(e) => patch(r.key, { term: e.target.value ? (Number(e.target.value) as Term) : undefined })}>
                        <option value="">—</option>
                        {[1, 2, 3].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select aria-label="Part" disabled={locked} className={inputClass} value={r.part} onChange={(e) => patch(r.key, { part: e.target.value as Part })}>
                        {PARTS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="max-w-[260px] text-xs">{titleFor(r)}</td>
                    <td className="text-xs whitespace-nowrap">
                      {r.state === "uploading" ? `${Math.round(r.progress * 100)}%` : r.state}
                      {r.duplicate ? <span className="block font-bold text-paid">duplicate</span> : null}
                      {r.state === "created" && r.message ? (
                        <Link className="block underline" href={`/admin/resources/${r.message}`}>
                          open
                        </Link>
                      ) : r.message ? (
                        <span className="block text-margin">{r.message}</span>
                      ) : null}
                    </td>
                    <td>
                      {r.state !== "created" ? (
                        <button type="button" disabled={busy} className="text-xs underline" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}>
                          remove
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={buttonClass} disabled={busy || rows.every((r) => r.state === "created")} onClick={run}>
          {busy ? "Working…" : `Upload & create ${rows.filter((r) => r.state !== "created").length} resource(s)`}
        </button>
        {message ? <span className="text-sm">{message}</span> : null}
      </div>
      </>
      )}
    </div>
  );
}
