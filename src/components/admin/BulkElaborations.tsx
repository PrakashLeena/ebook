"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { type ElabBulkFormat, type ElabGroup, groupElabFiles, groupProblems } from "@/lib/admin/elabGroups";
import { BULK_MAX } from "@/lib/validation/admin.schema";
import { MAX_HTML_BYTES, MAX_UPLOAD_BYTES } from "@/lib/validation/upload.schema";
import type { Lang, Level } from "@/shared/i18n/locales";

import { adminApi, describeError } from "./adminApi";
import { uploadThumbnail } from "./thumbnail";
import { buttonClass, inputClass, secondaryButtonClass, TableWrap } from "./ui";
import { browserAudioDuration, elabMimeOf, formatMb, sha256File, type UploadRef, uploadPdf, uploadToTmp } from "./upload";

const FORMAT_LABEL: Record<ElabBulkFormat, string> = {
  "html-video": "Chalkboard (HTML + audio)",
  "html-notes": "MCQ / notes HTML",
  pdf: "PDF",
};
const ACCEPT = ".html,.htm,.pdf,.m4a,.mp3,.aac,.ogg,text/html,application/pdf,audio/*";

type Status = { state: "ready" | "working" | "created" | "error"; message?: string; id?: string };

/**
 * Bulk upload for the Elaborations category (docs/20 U3). Files are grouped by base name
 * (X.html + X (mobile).html + X.m4a = one elaboration) and uploaded one group at a time through the
 * very same endpoint as the single form (POST /api/admin/elaborations); PDFs go through the normal
 * resource bulk route. Everything is created as a Draft, Paid at the category's default price.
 */
export function BulkElaborations({
  medium,
  level,
  subjectId,
  categoryId,
  defaultPriceCents,
}: {
  medium: Lang;
  level: Level;
  subjectId: string;
  categoryId: string;
  defaultPriceCents: number;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [formats, setFormats] = useState<Record<string, ElabBulkFormat>>({});
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [grade, setGrade] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const refs = useRef(new Map<string, UploadRef>());

  const { groups, rejected } = useMemo(() => groupElabFiles(files), [files]);
  const formatOf = (g: ElabGroup<File>): ElabBulkFormat | null => formats[g.key] ?? g.format;
  const problemsOf = (g: ElabGroup<File>) => {
    const f = formatOf(g);
    return f ? groupProblems(g, f) : ["Unknown file combination."];
  };
  const patch = (key: string, s: Status) => setStatus((p) => ({ ...p, [key]: s }));
  const step = (key: string, text: string) => setProgress((p) => ({ ...p, [key]: text }));

  function addFiles(list: FileList | null) {
    if (!list) return;
    setNote(null);
    setFiles((prev) => {
      const byName = new Map(prev.map((f) => [f.name, f]));
      for (const f of list) byName.set(f.name, f);
      const next = [...byName.values()];
      if (next.length > BULK_MAX * 3) setNote(`Too many files — keep a batch under ${BULK_MAX * 3}.`);
      return next.slice(0, BULK_MAX * 3);
    });
  }

  async function putFile(g: ElabGroup<File>, file: File, label: string): Promise<UploadRef> {
    const cacheKey = `${g.key}|${file.name}|${file.size}`;
    const hit = refs.current.get(cacheKey);
    if (hit) return hit;
    const mime = elabMimeOf(file.name);
    if (!mime) throw new Error(`${file.name}: unsupported file type`);
    step(g.key, `${label}: checking…`);
    const sha = await sha256File(file);
    const ref = await uploadToTmp(file, mime, sha, (p) => step(g.key, `${label}: ${Math.round((p.loaded / Math.max(1, p.total)) * 100)}%`));
    refs.current.set(cacheKey, ref);
    return ref;
  }

  async function uploadGroup(g: ElabGroup<File>): Promise<void> {
    const format = formatOf(g);
    const problems = problemsOf(g);
    if (!format || problems.length) return patch(g.key, { state: "error", message: problems[0] ?? "Cannot upload" });
    if (!subjectId) return patch(g.key, { state: "error", message: "Choose a subject first." });
    if (level === "grade" && !grade) return patch(g.key, { state: "error", message: "Choose a grade first." });
    patch(g.key, { state: "working" });
    try {
      if (format === "pdf") {
        const pdf = g.pdf!;
        step(g.key, "PDF: checking…");
        const sha = await sha256File(pdf);
        const upload = await uploadPdf(pdf, sha, (f) => step(g.key, `PDF: ${Math.round(f * 100)}%`));
        const res = await adminApi<{ created: { index: number; id: string }[]; failed: { index: number; error: string }[] }>("POST", "/api/admin/resources/bulk", {
          shared: { medium, level, subjectId, categoryId, isPaid: true, priceCents: defaultPriceCents, status: "draft" },
          rows: [{ ...(g.year ? { year: g.year } : {}), ...(level === "grade" && grade ? { grade } : {}), part: "full", upload }],
        });
        if (!res.ok) throw new Error(describeError(res));
        const created = res.data.created[0];
        if (!created) throw new Error(res.data.failed[0]?.error ?? "Could not create");
        await uploadThumbnail(created.id, pdf);
        return patch(g.key, { state: "created", id: created.id });
      }
      const html = await putFile(g, g.html!, "HTML");
      const mobile = g.mobile ? await putFile(g, g.mobile, "Mobile HTML") : undefined;
      const audio = g.audio ? await putFile(g, g.audio, "Audio") : undefined;
      const durationSecHint = g.audio ? await browserAudioDuration(g.audio) : undefined;
      step(g.key, "Saving…");
      const res = await adminApi<{ id: string }>("POST", "/api/admin/elaborations", {
        format,
        medium,
        level,
        subjectId,
        isPaid: true,
        priceCents: defaultPriceCents,
        status: "draft",
        ...(g.year ? { year: g.year } : {}),
        ...(level === "grade" && grade ? { grade } : {}),
        html,
        ...(mobile ? { mobileHtml: mobile } : {}),
        ...(audio ? { audio, ...(durationSecHint ? { durationSecHint } : {}) } : {}),
      });
      if (!res.ok) throw new Error(describeError(res));
      patch(g.key, { state: "created", id: res.data.id });
    } catch (err) {
      patch(g.key, { state: "error", message: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      step(g.key, "");
    }
  }

  async function runAll() {
    setNote(null);
    setBusy(true);
    for (const g of groups) {
      if (status[g.key]?.state === "created") continue;
      await uploadGroup(g); // one by one; a failure never stops the others
    }
    setBusy(false);
  }

  const total = groups.filter((g) => status[g.key]?.state !== "created").length;
  return (
    <div className="flex flex-col gap-3" data-bulk-elab>
      <p className="rounded-xl border border-line bg-card p-3 text-sm text-ink-2">
        Elaborations are created as <b>Draft</b>, <b>Paid · Rs {(defaultPriceCents / 100).toLocaleString("en-LK")}</b> — you can change both per item afterwards. Name files{" "}
        <code>X.html</code> (desktop), <code>X (mobile).html</code> (phone) and <code>X.m4a</code> (audio) so they group together; put the year in the name (e.g.{" "}
        <code>Physics 2021.html</code>). Limits: HTML {formatMb(MAX_HTML_BYTES)} each, audio {formatMb(MAX_UPLOAD_BYTES)}, PDF {formatMb(MAX_UPLOAD_BYTES)}.
      </p>

      {level === "grade" ? (
        <label className="flex items-center gap-2 text-sm font-semibold">
          Grade
          <select aria-label="Grade" className={`${inputClass} w-24`} value={grade ?? ""} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : undefined)}>
            <option value="">—</option>
            {[6, 7, 8, 9, 10].map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line p-5 text-center text-sm text-ink-2">
        <FileUp aria-hidden size={22} />
        2. Choose HTML, audio and PDF files for the elaborations
        <input data-bulk-elab-input type="file" accept={ACCEPT} multiple className="sr-only" onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
      </label>

      {rejected.length ? <p className="text-sm text-margin">Skipped (not .html, .htm, .pdf, .m4a, .mp3, .aac or .ogg): {rejected.map((f) => f.name).join(", ")}</p> : null}

      {groups.length ? (
        <section>
          <h2 className="mb-2 text-xs font-bold text-ink-2 uppercase">3. Check each elaboration</h2>
          <TableWrap>
            <thead>
              <tr>
                <th>Name</th>
                <th>Year</th>
                <th>Files</th>
                <th>Format</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const st = status[g.key] ?? { state: "ready" as const };
                const format = formatOf(g);
                const problems = problemsOf(g);
                const locked = busy || st.state === "created" || st.state === "working";
                return (
                  <tr key={g.key} data-elab-group={g.base} data-format={format ?? ""} data-state={st.state}>
                    <td className="max-w-[200px] break-all font-semibold">{g.base}</td>
                    <td>{g.year ?? "—"}</td>
                    <td className="text-xs">
                      {[g.html && "HTML", g.mobile && "mobile", g.audio && "audio", g.pdf && "PDF"].filter(Boolean).join(" + ")}
                      <small className="block text-ink-2">{formatMb([g.html, g.mobile, g.audio, g.pdf].reduce((n, f) => n + (f?.size ?? 0), 0))}</small>
                    </td>
                    <td>
                      <select aria-label="Format" disabled={locked} className={inputClass} value={format ?? ""} onChange={(e) => setFormats((p) => ({ ...p, [g.key]: e.target.value as ElabBulkFormat }))}>
                        {format === null ? <option value="">?</option> : null}
                        {(Object.keys(FORMAT_LABEL) as ElabBulkFormat[]).map((f) => (
                          <option key={f} value={f}>
                            {FORMAT_LABEL[f]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="text-xs">
                      {st.state === "created" && st.id ? (
                        <Link className="underline" href={`/admin/${g.pdf ? "resources" : "elaborations"}/${st.id}`}>
                          Draft created — open
                        </Link>
                      ) : st.state === "working" ? (
                        <span>{progress[g.key] || "Working…"}</span>
                      ) : st.state === "error" ? (
                        <span className="text-margin">{st.message}</span>
                      ) : problems.length ? (
                        <span className="text-margin">{problems[0]}</span>
                      ) : (
                        "Ready"
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {st.state === "error" ? (
                        <button type="button" disabled={busy} className="mr-2 text-xs font-semibold underline" onClick={() => void uploadGroup(g)}>
                          Retry
                        </button>
                      ) : null}
                      {st.state !== "created" ? (
                        <button
                          type="button"
                          disabled={locked}
                          className="text-xs underline"
                          onClick={() => {
                            const names = new Set([g.html, g.mobile, g.audio, g.pdf].filter(Boolean).map((f) => f!.name));
                            setFiles((p) => p.filter((f) => !names.has(f.name)));
                          }}
                        >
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
        <button type="button" data-bulk-elab-run className={buttonClass} disabled={busy || total === 0 || !subjectId} onClick={() => void runAll()}>
          {busy ? "Working…" : `Upload & create ${total} elaboration(s) as Draft`}
        </button>
        {files.length ? (
          <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => (setFiles([]), setStatus({}), refs.current.clear())}>
            Clear
          </button>
        ) : null}
        {!subjectId ? <span className="text-sm text-ink-2">Choose a subject first.</span> : null}
        {note ? <span className="text-sm">{note}</span> : null}
      </div>
    </div>
  );
}
