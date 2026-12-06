"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import type { LabelDictionaryData } from "@/lib/admin/labelDictionary";
import type { AdminCatalog } from "@/lib/admin/queries";
import type { ElabAdminFormat } from "@/lib/validation/elaboration.schema";
import { ELABORATIONS } from "@/shared/categories";
import { STREAM } from "@/shared/i18n/dictionary";
import { generateLabels, type LabelDictionary } from "@/shared/i18n/labels";
import { type L3, LANGS, type Lang, type Level, LEVELS, STREAMS, type Stream, type Term } from "@/shared/i18n/locales";

import { adminApi, describeError } from "./adminApi";
import { type DropResult, ElabFileDrop } from "./ElabFileDrop";
import { buttonClass, Field, inputClass, secondaryButtonClass } from "./ui";

const MEDIUM_LABEL = { ta: "Tamil", en: "English", si: "Sinhala" } as const;
const LEVEL_LABEL: Record<Level, string> = { al: "G.C.E. A/L", ol: "G.C.E. O/L", grade: "Grades 6–10" };
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear + 1 - 1995 + 1 }, (_, i) => thisYear + 1 - i);
const HTML_MAX = 2 * 1024 * 1024;
const AUDIO_MAX = 200 * 1024 * 1024;

export type ElaborationFormInitial = {
  id: string;
  format: ElabAdminFormat;
  medium: Lang;
  level: Level;
  subjectId: string;
  year?: number;
  grade?: number;
  term?: Term;
  relatedPaperId?: string;
  isPaid: boolean;
  priceCents?: number;
  customTitle?: L3;
  questionCount?: number;
  status: string;
  files: { html: string; mobile?: string; audio?: string; durationSec?: number };
};

type Paper = { id: string; title: string; year: number | null; status: string };

/**
 * Create / edit one HTML elaboration (docs/15 P1.2): medium → level → stream/grade → subject →
 * year → related paper → title (generated, editable) → Paid/Free + price → files → Save.
 */
export function ElaborationForm({
  catalog,
  dict,
  format,
  defaultPriceCents,
  initial,
}: {
  catalog: AdminCatalog;
  dict: LabelDictionaryData;
  format: ElabAdminFormat;
  defaultPriceCents: number;
  initial?: ElaborationFormInitial;
}) {
  const router = useRouter();
  const editing = Boolean(initial);
  const video = format === "html-video";
  const subjectsById = useMemo(() => new Map(catalog.subjects.map((s) => [s.id, s])), [catalog]);
  const initialSubject = initial ? subjectsById.get(initial.subjectId) : undefined;

  const [medium, setMedium] = useState<Lang>(initial?.medium ?? "ta");
  const [level, setLevel] = useState<Level>(initial?.level ?? "al");
  const [stream, setStream] = useState<Stream | "">(initialSubject?.primaryStream ?? initialSubject?.streams[0] ?? "");
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [grade, setGrade] = useState<number | undefined>(initial?.grade);
  const [term, setTerm] = useState<Term | undefined>(initial?.term);
  const [year, setYear] = useState<number | undefined>(initial ? initial.year : thisYear);
  const [paperId, setPaperId] = useState(initial?.relatedPaperId ?? "");
  const [papers, setPapers] = useState<Paper[]>([]);
  const [isPaid, setIsPaid] = useState(initial?.isPaid ?? true);
  const [price, setPrice] = useState(String((initial?.priceCents ?? defaultPriceCents) / 100));
  const [override, setOverride] = useState(Boolean(initial?.customTitle));
  const [custom, setCustom] = useState<L3>(initial?.customTitle ?? { en: "", si: "", ta: "" });
  const [questions, setQuestions] = useState(initial?.questionCount ? String(initial.questionCount) : "");
  const [html, setHtml] = useState<DropResult | null>(null);
  const [mobile, setMobile] = useState<DropResult | null>(null);
  const [removeMobile, setRemoveMobile] = useState(false);
  const [audio, setAudio] = useState<DropResult | null>(null);
  const [busy, setBusy] = useState<"draft" | "published" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const subjects = catalog.subjects.filter(
    (s) => s.active && s.level === level && s.mediums.includes(medium) && (level !== "al" || !stream || s.streams.includes(stream)),
  );
  const subject = subjectId ? subjectsById.get(subjectId) : undefined;
  const category = catalog.categories.find((c) => c.slug === ELABORATIONS);

  // Related past papers of this subject / medium (newest first); preselect the same year's paper.
  useEffect(() => {
    if (!subjectId) return;
    let live = true;
    void adminApi<{ papers: Paper[] }>("GET", `/api/admin/elaborations/papers?subjectId=${subjectId}&medium=${medium}`).then((r) => {
      if (!live) return;
      const list = r.ok ? r.data.papers : [];
      setPapers(list);
      setPaperId((cur) => (cur && list.some((p) => p.id === cur) ? cur : (list.find((p) => p.year === year)?.id ?? "")));
    });
    return () => {
      live = false;
    };
  }, [subjectId, medium, year]);

  const labelDict: LabelDictionary = useMemo(
    () => ({ ...dict, grade: (g: number) => dict.grade[g] ?? { en: `Grade ${g}`, si: `${g} ශ්‍රේණිය`, ta: `தரம் ${g}` } }),
    [dict],
  );
  const generated =
    subject && category
      ? generateLabels(
          {
            level,
            subject: { ...subject.names, slug: subject.slug },
            category: { singular: category.singular, slug: category.slug },
            year,
            grade,
            term,
            part: "full",
            medium,
          },
          labelDict,
        ).title
      : null;

  async function save(status: "draft" | "published" | null) {
    setError(null);
    if (!subjectId) return setError("Choose a subject.");
    if (level === "grade" && !grade) return setError("Choose a grade.");
    if (!editing && !html) return setError(video ? "Add the animation HTML." : "Add the HTML file.");
    if (!editing && video && !audio) return setError("Add the audio file.");
    const priceCents = Math.round(Number(price) * 100);
    if (isPaid && !(priceCents >= 100)) return setError("Enter a price of at least Rs 1.");
    if (override && !(custom.en.trim() && custom.si.trim() && custom.ta.trim())) return setError("Fill the title in all three languages, or untick “Edit title”.");
    const q = questions ? Number(questions) : undefined;

    const meta = {
      medium,
      level,
      subjectId,
      isPaid,
      ...(isPaid ? { priceCents } : {}),
    };
    setBusy(status ?? "save");
    const res = editing
      ? await adminApi("PATCH", `/api/admin/elaborations/${initial!.id}`, {
          ...meta,
          year: year ?? null,
          grade: level === "grade" ? (grade ?? null) : null,
          term: level === "grade" ? (term ?? null) : null,
          relatedPaperId: paperId || null,
          customTitle: override ? custom : null,
          questionCount: q ?? null,
          ...(html ? { html: html.ref } : {}),
          ...(mobile ? { mobileHtml: mobile.ref } : removeMobile ? { mobileHtml: null } : {}),
          ...(audio ? { audio: audio.ref, ...(audio.durationSec ? { durationSecHint: audio.durationSec } : {}) } : {}),
          ...(status ? { status } : {}),
        })
      : await adminApi<{ id: string }>("POST", "/api/admin/elaborations", {
          ...meta,
          format,
          ...(year ? { year } : {}),
          ...(level === "grade" && grade ? { grade } : {}),
          ...(level === "grade" && term ? { term } : {}),
          ...(paperId ? { relatedPaperId: paperId } : {}),
          ...(override ? { customTitle: custom } : {}),
          ...(q ? { questionCount: q } : {}),
          html: html!.ref,
          ...(mobile ? { mobileHtml: mobile.ref } : {}),
          ...(audio ? { audio: audio.ref, ...(audio.durationSec ? { durationSecHint: audio.durationSec } : {}) } : {}),
          status: status ?? "draft",
        });
    setBusy(null);
    if (!res.ok) return setError(describeError(res));
    router.push(`/admin/elaborations?tab=${video ? "videos" : "books"}&saved=1`);
    router.refresh();
  }

  const spinner = <Loader2 aria-hidden size={16} className="animate-spin" />;

  return (
    <form className="grid max-w-3xl grid-cols-1 gap-3 md:grid-cols-2" onSubmit={(e) => e.preventDefault()} noValidate>
      <Field label="1. Medium">
        <select className={inputClass} value={medium} onChange={(e) => (setMedium(e.target.value as Lang), setSubjectId(""))}>
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {MEDIUM_LABEL[l]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="2. Level">
        <select
          className={inputClass}
          value={level}
          onChange={(e) => {
            setLevel(e.target.value as Level);
            setSubjectId("");
            setGrade(undefined);
            setTerm(undefined);
            setStream("");
          }}
        >
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABEL[l]}
            </option>
          ))}
        </select>
      </Field>

      {level === "al" ? (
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
      ) : level === "grade" ? (
        <Field label="3. Grade">
          <select className={inputClass} value={grade ?? ""} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">Choose…</option>
            {(subject?.grades.length ? subject.grades : [6, 7, 8, 9, 10]).map((g) => (
              <option key={g} value={g}>
                Grade {g}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <Field label="4. Subject">
        <select className={inputClass} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">Choose…</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.names.en}
            </option>
          ))}
        </select>
      </Field>

      <Field label="5. Year">
        <select className={inputClass} value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">No year</option>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </Field>
      {level === "grade" ? (
        <Field label="Term (optional)">
          <select className={inputClass} value={term ?? ""} onChange={(e) => setTerm(e.target.value ? (Number(e.target.value) as Term) : undefined)}>
            <option value="">None</option>
            {[1, 2, 3].map((t) => (
              <option key={t} value={t}>
                Term {t}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <Field label="6. Related past paper (optional)" className="md:col-span-2">
        <select className={inputClass} value={paperId} onChange={(e) => setPaperId(e.target.value)} disabled={!subjectId}>
          <option value="">None</option>
          {papers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
              {p.status !== "published" ? ` (${p.status})` : ""}
            </option>
          ))}
        </select>
      </Field>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3 md:col-span-2">
        <legend className="px-1 text-xs font-bold text-ink-2">7. Title</legend>
        {generated ? (
          <ul className="text-sm">
            {(["en", "si", "ta"] as const).map((l) => (
              <li key={l} lang={l} className={override ? "text-ink-2 line-through" : ""}>
                {generated[l]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-2">Choose a subject to see the generated title.</p>
        )}
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="size-4"
            checked={override}
            onChange={(e) => {
              setOverride(e.target.checked);
              if (e.target.checked && generated && !custom.en) setCustom(generated);
            }}
          />
          Edit title
        </label>
        {override
          ? (["en", "si", "ta"] as const).map((l) => (
              <Field key={l} label={`Title (${l})`}>
                <input className={inputClass} lang={l} value={custom[l]} onChange={(e) => setCustom({ ...custom, [l]: e.target.value })} />
              </Field>
            ))
          : null}
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-lg border border-line p-3 md:col-span-2">
        <legend className="px-1 text-xs font-bold text-ink-2">8. Price</legend>
        <div className="flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="Paid or free" className="inline-flex rounded-lg border border-line p-0.5">
            {[
              [true, "Paid"],
              [false, "Free"],
            ].map(([v, label]) => (
              <button
                key={String(v)}
                type="button"
                role="radio"
                aria-checked={isPaid === v}
                onClick={() => setIsPaid(v as boolean)}
                className={`min-h-9 rounded-md px-3 text-sm font-bold ${isPaid === v ? (v ? "bg-paid text-white" : "bg-free text-white") : "text-ink-2"}`}
              >
                {label as string}
              </button>
            ))}
          </div>
          {isPaid ? (
            <label className="flex items-center gap-2 text-sm font-semibold">
              Rs
              <input type="number" min={1} step="1" inputMode="decimal" className={`${inputClass} w-28`} value={price} onChange={(e) => setPrice(e.target.value)} />
            </label>
          ) : (
            <span className="text-sm text-ink-2">Free — students still sign in to open it.</span>
          )}
        </div>
        {!video ? (
          <Field label="Number of MCQs / questions (optional, shown on the card)">
            <input type="number" min={1} max={1000} className={`${inputClass} w-32`} value={questions} onChange={(e) => setQuestions(e.target.value)} />
          </Field>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2 md:col-span-2">
        <span className="text-xs font-bold text-ink-2">9. Files</span>
        <ElabFileDrop
          label={video ? "Animation HTML (PC / responsive)" : "Elaboration HTML (interactive notes)"}
          kind="html"
          maxBytes={HTML_MAX}
          hint="One self-contained .html file, ≤ 2 MB, UTF-8. No external scripts, iframes or calls to other sites."
          current={initial?.files.html}
          onChange={setHtml}
        />
        {video ? (
          <>
            <ElabFileDrop
              label="Audio (MP3 / M4A)"
              kind="audio"
              maxBytes={AUDIO_MAX}
              hint="The narration. .mp3, .m4a, .aac or .ogg, ≤ 200 MB."
              current={initial?.files.audio ? `${initial.files.audio}${initial.files.durationSec ? ` · ${Math.round(initial.files.durationSec / 60)} min` : ""}` : undefined}
              onChange={setAudio}
            />
            <details className="rounded-xl border border-line p-3 text-sm" open={Boolean(initial?.files.mobile)}>
              <summary className="cursor-pointer font-semibold">Mobile HTML (optional)</summary>
              <p className="my-2 text-xs text-ink-2">
                If your HTML adapts to phones (like the 2021 Physics file with LAYOUT &apos;auto&apos;), leave Mobile empty.
              </p>
              <ElabFileDrop label="Mobile HTML (phones < 768px)" kind="html" maxBytes={HTML_MAX} current={initial?.files.mobile} onChange={setMobile} />
              {initial?.files.mobile && !mobile ? (
                <label className="mt-2 flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" className="size-4" checked={removeMobile} onChange={(e) => setRemoveMobile(e.target.checked)} />
                  Remove the mobile page (phones get the main HTML)
                </label>
              ) : null}
            </details>
          </>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-margin/10 p-2 text-sm text-margin md:col-span-2">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2 md:col-span-2">
        {editing ? (
          <button type="button" className={buttonClass} disabled={busy != null} onClick={() => void save(null)}>
            {busy ? spinner : null}
            {busy ? "Saving…" : "Save changes"}
          </button>
        ) : (
          <>
            <button type="button" className={`${buttonClass} bg-free`} disabled={busy != null} onClick={() => void save("published")}>
              {busy === "published" ? spinner : null}
              {busy === "published" ? "Publishing…" : "Save & publish"}
            </button>
            <button type="button" className={secondaryButtonClass} disabled={busy != null} onClick={() => void save("draft")}>
              {busy === "draft" ? spinner : null}
              Save draft
            </button>
          </>
        )}
      </div>
    </form>
  );
}
