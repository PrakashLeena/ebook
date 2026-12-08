"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, FileUp, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import type { LabelDictionaryData } from "@/lib/admin/labelDictionary";
import type { AdminCatalog } from "@/lib/admin/queries";
import { ALWAYS_FREE_MESSAGE, isAlwaysFreeCategory, isElaborations } from "@/shared/categories";
import { STREAM } from "@/shared/i18n/dictionary";
import { generateLabels, type LabelDictionary } from "@/shared/i18n/labels";
import { LANGS, type L3, type Level, LEVELS, PARTS, STREAMS, type Stream, type Term } from "@/shared/i18n/locales";
import { type ResourceMetaInput, resourceMetaSchema } from "@/lib/validation/admin.schema";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
import { LabelPreview } from "./LabelPreview";
import { buttonClass, Field, inputClass, secondaryButtonClass } from "./ui";
import { uploadThumbnail } from "./thumbnail";
import { finalizePaidPages, uploadPaidPages } from "./paidPages";
import { findDuplicates, formatMb, sha256File, type UploadRef, uploadPdf } from "./upload";

const MEDIUM_LABEL = { ta: "Tamil", en: "English", si: "Sinhala" } as const;
const LEVEL_LABEL: Record<Level, string> = { al: "G.C.E. A/L", ol: "G.C.E. O/L", grade: "Grades 6–10" };
const PART_LABEL = {
  full: "Full paper",
  "part-1": "Part I",
  "part-2": "Part II",
  "part-3": "Part III",
  "marking-scheme": "Marking scheme",
  answers: "Answers",
} as const;

const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear + 1 - 1995 + 1 }, (_, i) => thisYear + 1 - i);

const toNumber = (v: unknown) => (v === "" || v == null ? undefined : Number(v));
const toId = (v: unknown) => (v === "" || v == null ? undefined : String(v));

/** The editable metadata of an existing resource (drops display-only fields). */
function metaOf(initial: ResourceFormInitial): ResourceMetaInput {
  const meta: Record<string, unknown> = { ...initial };
  for (const k of ["id", "status", "fileName", "sizeBytes", "sha256"]) delete meta[k];
  return meta as ResourceMetaInput;
}

export type ResourceFormInitial = ResourceMetaInput & { id: string; status: string; fileName: string; sizeBytes: number; sha256: string };

/**
 * Single upload / edit form (docs/07-admin.md §2): dependent dropdowns (no free text), live
 * trilingual label preview, sha256 in the browser, presigned upload with progress, duplicate
 * warning, Save draft / Publish. Validated with the same Zod schema as the API.
 */
export function ResourceForm({
  catalog,
  dict,
  initial,
}: {
  catalog: AdminCatalog;
  dict: LabelDictionaryData;
  initial?: ResourceFormInitial;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const editing = Boolean(initial);
  const subjectsById = useMemo(() => new Map(catalog.subjects.map((s) => [s.id, s])), [catalog]);

  const doe = catalog.sources.find((s) => s.type === "doe");
  const pastPapers = catalog.categories.find((c) => c.slug === "past-papers");

  const form = useForm<ResourceMetaInput>({
    resolver: zodResolver(resourceMetaSchema),
    defaultValues: initial
      ? metaOf(initial)
      : {
          medium: "si",
          level: "al",
          part: "full",
          isPaid: false,
          watermark: true,
          maxDownloadsPerPurchase: 5,
          categoryId: pastPapers?.id,
          sourceId: doe?.id,
          year: thisYear,
        },
  });
  const { register, setValue, control, handleSubmit, formState } = form;
  const v = useWatch({ control }) as Partial<ResourceMetaInput>;

  const initialSubject = initial ? subjectsById.get(initial.subjectId) : undefined;
  const [stream, setStream] = useState<Stream | "">(initialSubject?.primaryStream ?? initialSubject?.streams[0] ?? "");
  const [override, setOverride] = useState(Boolean(initial?.customTitle));

  // ── Dependent option lists ─────────────────────────────────────────────────────────────
  const subjects = catalog.subjects.filter(
    (s) =>
      s.active &&
      s.level === v.level &&
      v.medium != null &&
      s.mediums.includes(v.medium) &&
      (v.level !== "al" || !stream || s.streams.includes(stream)),
  );
  const subject = v.subjectId ? subjectsById.get(v.subjectId) : undefined;
  const categories = catalog.categories.filter(
    (c) =>
      c.active &&
      v.level != null &&
      c.levels.includes(v.level) &&
      (c.streams.length === 0 || !stream || c.streams.includes(stream)) &&
      (c.subjectIds.length === 0 || (subject && c.subjectIds.includes(subject.id))),
  );
  const category = catalog.categories.find((c) => c.id === v.categoryId);
  const isTermPapers = category?.slug === "term-papers";
  const usesGrade = v.level === "grade" || (v.level === "ol" && isTermPapers);

  // ── Label preview (same generator as the server) ───────────────────────────────────────
  const labelDict: LabelDictionary = useMemo(
    () => ({ ...dict, grade: (g: number) => dict.grade[g] ?? { en: `Grade ${g}`, si: `${g} ශ්‍රේණිය`, ta: `தரம் ${g}` } }),
    [dict],
  );
  const source = catalog.sources.find((s) => s.id === v.sourceId);
  const labels =
    subject && category && v.medium && v.level && v.part
      ? generateLabels(
          {
            level: v.level,
            subject: { ...subject.names, slug: subject.slug },
            category: { singular: category.singular, slug: category.slug },
            year: v.year,
            grade: v.grade,
            term: v.term as Term | undefined,
            source: source && { ...source.names, slug: source.slug, isDoe: source.type === "doe" },
            part: v.part,
            medium: v.medium,
          },
          labelDict,
        )
      : null;

  // ── File: hash → duplicate check → presigned upload with progress ──────────────────────
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [upload, setUpload] = useState<UploadRef | null>(null);
  const [fileStatus, setFileStatus] = useState<string>("");
  const [duplicates, setDuplicates] = useState<{ id: string; title: string; status: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function chooseFile(f: File | undefined) {
    setUpload(null);
    setDuplicates([]);
    setError(null);
    if (!f) return setFile(null);
    if (f.type && f.type !== "application/pdf") return setError("Choose a PDF file.");
    setFile(f);
    setProgress(0);
    try {
      setFileStatus("Checking file…");
      const sha = await sha256File(f);
      if (v.medium) setDuplicates((await findDuplicates(sha, v.medium)).filter((d) => d.id !== initial?.id));
      setFileStatus("Uploading to R2…");
      setUpload(await uploadPdf(f, sha, setProgress));
      setFileStatus("Uploaded");
    } catch (err) {
      setFileStatus("");
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  // ── Submit ─────────────────────────────────────────────────────────────────────────────
  const submit = (status: "draft" | "published" | null) =>
    handleSubmit(async (meta) => {
      setError(null);
      if (!editing && !upload) return setError("Upload the PDF first.");
      if (file && !upload) return setError("Wait for the PDF upload to finish, or select the file again.");
      const customTitle = override ? meta.customTitle : undefined;
      if (override && !(customTitle?.en && customTitle.si && customTitle.ta)) return setError("Fill all three override titles, or untick override.");
      const payload = { ...meta, customTitle, ...(meta.isPaid ? {} : { priceCents: undefined }) };
      const publishWhenReady = status === "published" || (status === null && initial?.status === "published");
      // Paid items and every PDF elaboration (free ones too) open in the page-image reader.
      const needsReaderPages = meta.isPaid || isElaborations(catalog.categories.find((item) => item.id === meta.categoryId)?.slug);
      const saveStatus = needsReaderPages && upload ? "draft" : status;
      setBusy(true);
      const res = editing
        ? await adminApi<{ id: string; warning?: string }>("PATCH", `/api/admin/resources/${initial!.id}`, {
            ...payload,
            customTitle: override ? customTitle : initial?.customTitle ? null : undefined,
            ...(upload ? { upload } : {}),
            ...(saveStatus ? { status: saveStatus } : {}),
          })
        : await adminApi<{ id: string; warning?: string }>("POST", "/api/admin/resources", { ...payload, upload, status: saveStatus ?? "draft" });
      if (!res.ok) {
        setBusy(false);
        return setError(describeError(res));
      }
      // docs/18 S2: the website line couldn't be added (encrypted / unreadable / huge PDF).
      if (res.data.warning) toast(res.data.warning, { tone: "error" });
      if (needsReaderPages && file && upload) {
        try {
          setFileStatus("Rendering and uploading protected pages…");
          const pageCount = await uploadPaidPages(file, res.data.id, (completed, total) => {
            setProgress(total === 0 ? 1 : completed / total);
            setFileStatus(`Rendering and uploading protected pages… ${completed}/${total}`);
          });
          await finalizePaidPages(res.data.id, pageCount);
          if (publishWhenReady) {
            const published = await adminApi<{ id: string }>("PATCH", `/api/admin/resources/${res.data.id}`, {
              ...payload,
              customTitle: override ? customTitle : initial?.customTitle ? null : undefined,
              status: "published",
            });
            if (!published.ok) throw new Error(describeError(published));
          }
        } catch (pageError) {
          setBusy(false);
          setError(pageError instanceof Error ? pageError.message : "Protected page rendering failed.");
          if (!editing) router.push(`/admin/resources/${res.data.id}?created=1`);
          return;
        }
      }
      const selectedCategory = catalog.categories.find((item) => item.id === meta.categoryId);
      const needsPagePreview = meta.isPaid || selectedCategory?.slug !== "past-papers";
      if (file && upload && needsPagePreview) {
        // Books and non-past-paper resources retain their page-1 preview.
        setFileStatus("Making the page-1 preview…");
        const thumbError = await uploadThumbnail(res.data.id, file);
        setFileStatus(thumbError ? `Saved. Preview image failed: ${thumbError}` : "Saved with preview");
      } else if (file && upload) {
        setFileStatus("Saved; using a text cover");
      }
      setBusy(false);
      if (editing) {
        setUpload(null);
        setFile(null);
        router.refresh();
      } else {
        router.push(`/admin/resources/${res.data.id}?created=1`);
      }
    });

  const err = (name: keyof ResourceMetaInput) => formState.errors[name]?.message as string | undefined;

  // ── docs/15 P2: new uploads are a 3-step wizard (Details → File → Review); editing stays one form.
  const wizard = !editing;
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const STEPS = ["Details", "File", "Review"] as const;
  /** Fields of a step stay mounted (form state is kept); only the current step is shown. */
  const stepClass = (n: 0 | 1 | 2) => (!wizard || step === n ? "contents" : "hidden");
  async function goTo(next: 0 | 1 | 2) {
    setError(null);
    if (next > step && step === 0) {
      const ok = await form.trigger();
      if (!ok) return setError("Fix the highlighted fields first.");
      if (override && !(v.customTitle?.en && v.customTitle.si && v.customTitle.ta)) return setError("Fill all three override titles, or untick override.");
    }
    if (next === 2 && !upload) return setError(file ? "Wait for the upload to finish." : "Choose the PDF first.");
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const reviewRows: [string, string | undefined][] = [
    ["Medium", v.medium ? MEDIUM_LABEL[v.medium] : undefined],
    ["Level", v.level ? LEVEL_LABEL[v.level] : undefined],
    ["Subject", subject?.names.en],
    ["Category", category?.names.en],
    ["Grade / term", v.grade ? `Grade ${v.grade}${v.term ? ` · Term ${v.term}` : ""}` : undefined],
    ["Year", v.year ? String(v.year) : undefined],
    ["Source", source?.names.en],
    ["Part", v.part ? PART_LABEL[v.part] : undefined],
    ["Price", isAlwaysFreeCategory(category?.slug) || !v.isPaid ? "Free" : v.priceCents ? `Rs. ${v.priceCents / 100}` : "—"],
    ["File", file ? `${file.name} · ${formatMb(file.size)}` : undefined],
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <form className="grid grid-cols-1 content-start gap-3 md:grid-cols-2" onSubmit={(e) => e.preventDefault()} noValidate>
        {wizard ? (
          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
            <ol aria-label="Upload steps" className="flex items-center gap-1.5 text-sm font-semibold">
              {STEPS.map((label, i) => {
                const done = i < step;
                const on = i === step;
                return (
                  <li key={label} className="flex items-center gap-1.5">
                    {i > 0 ? <span aria-hidden className="h-px w-4 bg-line" /> : null}
                    <span
                      aria-current={on ? "step" : undefined}
                      className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${on ? "bg-ink text-white" : done ? "bg-free text-white" : "bg-line text-ink-2"}`}
                    >
                      {done ? <Check aria-hidden size={14} /> : i + 1}
                    </span>
                    <span className={on ? "text-ink" : "text-ink-2"}>{label}</span>
                  </li>
                );
              })}
            </ol>
            <Link href="/admin/bulk-upload" className="text-xs font-semibold text-ink-2 underline">
              Many files? Bulk upload
            </Link>
          </div>
        ) : null}
        <div className={stepClass(0)}>
        <Field label="1. Medium" error={err("medium")}>
          <select className={inputClass} {...register("medium")}>
            {LANGS.map((l) => (
              <option key={l} value={l}>
                {MEDIUM_LABEL[l]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="2. Level" error={err("level")}>
          <select
            className={inputClass}
            {...register("level", {
              onChange: () => {
                setValue("subjectId", "" as never);
                setValue("grade", undefined);
                setValue("term", undefined);
                setStream("");
              },
            })}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </Field>

        {v.level === "al" ? (
          <Field label="3. Stream (filters subjects)">
            <select className={inputClass} value={stream} onChange={(e) => setStream(e.target.value as Stream | "")}>
              <option value="">All streams</option>
              {STREAMS.map((s) => (
                <option key={s} value={s}>
                  {STREAM[s].en}
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        <Field label="4. Subject" error={err("subjectId")}>
          <select className={inputClass} {...register("subjectId", { setValueAs: toId })}>
            <option value="">Choose…</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.names.en}
                {s.streams.length > 1 ? ` (shared: ${s.streams.map((x) => STREAM[x].en).join(", ")})` : ""}
              </option>
            ))}
          </select>
        </Field>

        <Field label="5. Category" error={err("categoryId")}>
          <select
            className={inputClass}
            {...register("categoryId", {
              setValueAs: toId,
              onChange: (e) => {
                const c = catalog.categories.find((x) => x.id === e.target.value);
                if (!c || editing) return;
                setValue("isPaid", c.defaultPaid);
                if (c.defaultPriceCents) setValue("priceCents", c.defaultPriceCents);
                if (isAlwaysFreeCategory(c.slug)) setValue("isPaid", false);
                if (c.slug === "past-papers" && doe) setValue("sourceId", doe.id);
                if (c.slug === "term-papers" && v.level === "ol") setValue("grade", 11);
              },
            })}
          >
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.names.en}
              </option>
            ))}
          </select>
        </Field>

        {usesGrade ? (
          <>
            <Field label="6. Grade" error={err("grade")}>
              <select className={inputClass} {...register("grade", { setValueAs: toNumber })}>
                <option value="">Choose…</option>
                {(v.level === "ol" ? [11] : (subject?.grades ?? [6, 7, 8, 9, 10])).map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Term" error={err("term")}>
              <select className={inputClass} {...register("term", { setValueAs: toNumber })}>
                <option value="">None</option>
                {[1, 2, 3].map((t) => (
                  <option key={t} value={t}>
                    Term {t}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : null}

        <Field label={usesGrade ? "Year" : "6. Year"} error={err("year")}>
          <select className={inputClass} {...register("year", { setValueAs: toNumber })}>
            <option value="">No year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </Field>

        <Field label="7. Source" error={err("sourceId")}>
          <select className={inputClass} {...register("sourceId", { setValueAs: toId })}>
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

        <Field label="8. Paper part" error={err("part")}>
          <select className={inputClass} {...register("part")}>
            {PARTS.map((p) => (
              <option key={p} value={p}>
                {PART_LABEL[p]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="9. Syllabus (optional)">
          <select className={inputClass} {...register("syllabus", { setValueAs: (x) => (x === "" ? undefined : x) })}>
            <option value="">—</option>
            <option value="old">Old</option>
            <option value="new">New</option>
          </select>
        </Field>

        <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3 md:col-span-2">
          <legend className="px-1 text-xs font-bold text-ink-2">10. Pricing</legend>
          {isAlwaysFreeCategory(category?.slug) ? (
            <p className="text-sm text-ink-2">Free — {ALWAYS_FREE_MESSAGE.toLowerCase()}.</p>
          ) : (<>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4" {...register("isPaid")} />
            Paid (stored in the private bucket, sold through PayHere)
          </label>
          {v.isPaid ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Field label="Price (LKR)" error={err("priceCents")}>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  inputMode="decimal"
                  className={inputClass}
                  defaultValue={v.priceCents ? v.priceCents / 100 : undefined}
                  onChange={(e) => setValue("priceCents", e.target.value === "" ? undefined : Math.round(Number(e.target.value) * 100), { shouldValidate: true })}
                />
              </Field>
              <Field label="Max downloads per purchase" error={err("maxDownloadsPerPurchase")}>
                <input type="number" min={1} max={50} className={inputClass} {...register("maxDownloadsPerPurchase", { valueAsNumber: true })} />
              </Field>
              <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
                <input type="checkbox" className="size-4" {...register("watermark")} />
                Watermark per buyer
              </label>
            </div>
          ) : null}
          </>)}
        </fieldset>

        </div>
        <div className={stepClass(1)}>
        <div className="flex flex-col gap-2 rounded-xl border-2 border-dashed border-line p-4 text-center text-sm text-ink-2 md:col-span-2">
          <label className="flex cursor-pointer flex-col items-center gap-1">
            <FileUp aria-hidden size={22} />
            <span>
              {editing ? "Replace the PDF (optional)" : "11. Choose the PDF"} — uploads straight to Cloudflare R2
            </span>
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => chooseFile(e.target.files?.[0])} />
          </label>
          {editing && !file ? (
            <span className="text-xs">
              Current: <code>{initial!.fileName}</code> · {formatMb(initial!.sizeBytes)}
            </span>
          ) : null}
          {file ? (
            <div className="text-left">
              <b className="text-ink">{file.name}</b> · {formatMb(file.size)} · {fileStatus}
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                <i className="block h-full bg-free transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            </div>
          ) : null}
          {duplicates.length > 0 ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-paid-tint p-2 text-left text-xs text-ink">
              <TriangleAlert aria-hidden size={16} className="mt-0.5 shrink-0 text-paid" />
              <span>
                <b>Duplicate:</b> this exact file already exists in this medium:{" "}
                {duplicates.map((d, i) => (
                  <span key={d.id}>
                    {i > 0 ? ", " : ""}
                    <Link className="underline" href={`/admin/resources/${d.id}`}>
                      {d.title}
                    </Link>{" "}
                    ({d.status})
                  </span>
                ))}
                . You can still save it.
              </span>
            </div>
          ) : null}
        </div>

        </div>
        <div className={stepClass(0)}>
        <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3 md:col-span-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              className="size-4"
              checked={override}
              onChange={(e) => {
                setOverride(e.target.checked);
                if (!e.target.checked) setValue("customTitle", undefined);
              }}
            />
            13. Override title (special books only)
          </label>
          {override
            ? (["en", "si", "ta"] as (keyof L3)[]).map((lang) => (
                <Field key={lang} label={`Title (${lang})`}>
                  <input className={inputClass} lang={lang} {...register(`customTitle.${lang}` as const)} />
                </Field>
              ))
            : null}
        </fieldset>
        </div>

        {wizard && step === 2 ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-line p-3 text-sm md:col-span-2">
            {reviewRows
              .filter(([, value]) => value)
              .map(([k, value]) => (
                <div key={k} className="contents">
                  <dt className="text-ink-2">{k}</dt>
                  <dd className="font-semibold break-words">{value}</dd>
                </div>
              ))}
          </dl>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg bg-margin/10 p-2 text-sm text-margin md:col-span-2">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2 md:col-span-2">
          {wizard && step > 0 ? (
            <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => goTo((step - 1) as 0 | 1)}>
              Back
            </button>
          ) : null}
          {wizard && step < 2 ? (
            <button type="button" className={buttonClass} disabled={step === 1 && file != null && !upload} onClick={() => goTo((step + 1) as 1 | 2)}>
              {step === 1 && file != null && !upload ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              Next
            </button>
          ) : editing ? (
            <button type="button" className={buttonClass} disabled={busy || (file != null && !upload)} onClick={submit(null)}>
              {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              {busy ? "Saving…" : "Save changes"}
            </button>
          ) : (
            <>
              <button type="button" className={secondaryButtonClass} disabled={busy || !upload} onClick={submit("draft")}>
                Save draft
              </button>
              <button type="button" className={`${buttonClass} bg-free`} disabled={busy || !upload} onClick={submit("published")}>
                {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
                {busy ? "Publishing…" : "Publish"}
              </button>
            </>
          )}
        </div>
      </form>

      <aside className={`rounded-xl border border-line bg-paper p-3 lg:sticky lg:top-4 lg:block lg:self-start ${wizard && step !== 2 ? "hidden" : ""}`}>
        <LabelPreview
          labels={labels}
          customTitle={override ? (v.customTitle as L3 | undefined) : undefined}
          subjectName={subject?.names.en}
          streams={subject?.streams ?? []}
        />
      </aside>
    </div>
  );
}
