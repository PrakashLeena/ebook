"use client";

import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { interactiveToJson, isInteractiveMcqHtml } from "@/lib/mcq/interactive";
import { extractInteractive } from "@/lib/mcq/interactiveSandbox";
import { isBlankChoice } from "@/shared/mcq";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
import { buttonClass, Card, fileInputClass, inputClass, secondaryButtonClass } from "./ui";

type Paper = { id: string; title: string; year: number | null; medium: string; status: string; setSlug: string | null };
type Issue = { level: "error" | "warning"; message: string; q?: number; line?: number };
type PreviewQ = { n: number; text: string; options: { key: string; text: string }[]; answer: string | null; explanation: string | null; layout: string; images: number };
type Preview = { issues: Issue[]; titleHint: string | null; yearHint: number | null; durationSec: number | null; canPublish: boolean; questions: PreviewQ[] };

/** Vercel rejects request bodies over 4.5 MB; stay under it. */
const BODY_LIMIT = 4_400_000;
type Interactive = { questions: number; images: number; widgets: number; payloadBytes: number };

const readText = (f: File) => f.text();
const readDataUrl = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

/**
 * docs/18 S5 upload: pick the past paper, drop the standardized MCQ HTML (or JSON + its images),
 * or an Interactive MCQ HTML (docs/20 U4: `const Q=[…]`, read in a locked iframe in THIS browser —
 * the server never runs uploaded JavaScript — and converted to the JSON upload),
 * Check → the server's own parse is shown as a preview table with errors / warnings (JSON errors
 * carry line numbers) → Save draft or Publish. The server parses the file again on save.
 */
export function McqUploadForm({ initialPaperId = "" }: { initialPaperId?: string }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [papers, setPapers] = useState<Paper[] | null>(null);
  const [filter, setFilter] = useState("");
  const [paperId, setPaperId] = useState(initialPaperId);
  const [file, setFile] = useState<{ name: string; format: "json" | "html"; source: string } | null>(null);
  const [interactive, setInteractive] = useState<Interactive | null>(null);
  const [reading, setReading] = useState(false);
  const [images, setImages] = useState<Record<string, string>>({});
  const [minutes, setMinutes] = useState(120);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void adminApi<{ papers: Paper[] }>("GET", "/api/admin/mcq/papers").then((r) => {
      if (r.ok) setPapers(r.data.papers);
      else setError(describeError(r));
    });
  }, []);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (papers ?? []).filter((p) => !q || `${p.year ?? ""} ${p.medium} ${p.title}`.toLowerCase().includes(q) || p.id === paperId);
  }, [papers, filter, paperId]);
  const paper = papers?.find((p) => p.id === paperId);

  const body = (extra: Record<string, unknown>) => ({
    format: file!.format,
    source: file!.source,
    ...(file!.format === "json" && Object.keys(images).length ? { images } : {}),
    paperId,
    durationSec: Math.round(minutes * 60),
    ...extra,
  });

  async function pickFile(f: File | undefined) {
    setPreview(null);
    setInteractive(null);
    setError(null);
    if (!f) return setFile(null);
    if (f.size > 3_000_000) return setError("File too large (max 3 MB)");
    const source = await readText(f);
    if (/\.json$/i.test(f.name)) {
      setImages({});
      return setFile({ name: f.name, format: "json", source });
    }
    if (!isInteractiveMcqHtml(source)) {
      setImages({});
      return setFile({ name: f.name, format: "html", source });
    }
    setFile(null);
    setImages({});
    setReading(true);
    const out = await extractInteractive(source);
    setReading(false);
    if (!out.ok) return setError(out.error);
    const c = interactiveToJson(out.message);
    if (c.problems.length) return setError(c.problems.join("; "));
    const payloadBytes = JSON.stringify({ format: "json", source: c.json, images: c.images }).length;
    if (payloadBytes > BODY_LIMIT) return setError(`The converted file is ${(payloadBytes / 1e6).toFixed(1)} MB; the upload limit is about 4.4 MB. Remove or shrink images.`);
    setImages(c.images);
    setInteractive({ questions: c.questions, images: Object.keys(c.images).length, widgets: c.widgets, payloadBytes });
    setFile({ name: f.name, format: "json", source: c.json });
  }

  async function check() {
    if (!file || !paperId) return;
    setBusy("check");
    setError(null);
    const r = await adminApi<{ preview: Preview }>("POST", "/api/admin/mcq", body({ dryRun: true }));
    setBusy(null);
    if (r.ok) {
      setPreview(r.data.preview);
      if (r.data.preview.durationSec) setMinutes(Math.round(r.data.preview.durationSec / 60));
    } else setError(describeError(r));
  }

  async function save(publish: boolean) {
    setBusy("save");
    setError(null);
    const r = await adminApi<{ slug: string; questions: number; images: number }>("POST", "/api/admin/mcq", body({ publish }));
    setBusy(null);
    if (!r.ok) {
      setError(describeError(r));
      return;
    }
    toast(`${publish ? "Published" : "Saved"}: ${r.data.questions} questions, ${r.data.images} images`);
    router.push("/admin/mcq");
    router.refresh();
  }

  const errors = preview?.issues.filter((i) => i.level === "error") ?? [];
  const warnings = preview?.issues.filter((i) => i.level === "warning") ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card title="1 · Past paper">
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <input className={inputClass} placeholder="Filter: 2021 physics ta" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter papers" />
          <select className={inputClass} value={paperId} onChange={(e) => setPaperId(e.target.value)} aria-label="Past paper">
            <option value="">{papers ? `Choose a paper (${shown.length})` : "Loading papers…"}</option>
            {shown.map((p) => (
              <option key={p.id} value={p.id}>
                {p.year ?? "—"} · {p.medium} · {p.title}
                {p.status !== "published" ? ` (${p.status})` : ""}
                {p.setSlug ? " · has a set (will be replaced)" : ""}
              </option>
            ))}
          </select>
        </div>
        {paper?.setSlug ? <p className="mt-2 text-xs text-paid">This paper already has a set — saving replaces its questions (same URL).</p> : null}
      </Card>

      <Card title={paper?.setSlug ? "2 · Re-upload file (replaces this paper's questions)" : "2 · File"}>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Standardized MCQ HTML, Interactive MCQ HTML, or JSON
            <input type="file" accept=".html,.htm,.json,text/html,application/json" className={fileInputClass} data-mcq-file onChange={(e) => void pickFile(e.target.files?.[0])} />
          </label>
          {reading ? (
            <p className="flex items-center gap-1.5 text-sm text-ink-2">
              <Loader2 aria-hidden size={15} className="animate-spin" /> Reading the Interactive file in a sandbox…
            </p>
          ) : null}
          {interactive ? (
            <p data-mcq-interactive className="rounded-lg bg-paper p-2 text-sm">
              Interactive MCQ HTML detected: questions are extracted in a sandbox. Found {interactive.questions} questions, {interactive.images} images, payload {(interactive.payloadBytes / 1e6).toFixed(2)} MB.
            </p>
          ) : null}
          {file?.format === "json" && !interactive ? (
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Images named in the JSON (&quot;image&quot;: &quot;q1.png&quot;)
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/gif,image/webp"
                className={fileInputClass}
                onChange={async (e) => {
                  const out: Record<string, string> = {};
                  for (const f of Array.from(e.target.files ?? [])) out[f.name] = await readDataUrl(f);
                  setImages(out);
                  setPreview(null);
                }}
              />
              <span className="text-xs font-normal text-ink-2">{Object.keys(images).length} image(s) selected</span>
            </label>
          ) : null}
          <label className="flex max-w-48 flex-col gap-1 text-sm font-semibold">
            Time (minutes)
            <input className={inputClass} type="number" min={5} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 120)} />
          </label>
          <div>
            <button type="button" className={buttonClass} disabled={!file || !paperId || busy !== null || reading} onClick={check}>
              {busy === "check" ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              Check file
            </button>
          </div>
        </div>
      </Card>

      {error ? <p className="rounded-lg bg-margin/10 p-3 text-sm text-margin">{error}</p> : null}

      {preview ? (
        <Card title={`3 · Preview — ${preview.questions.length} questions`}>
          {preview.titleHint ? <p className="mb-2 text-sm text-ink-2">File title: {preview.titleHint}</p> : null}
          {interactive ? (
            <p data-mcq-banner className="mb-3 rounded-lg bg-paid-tint p-2 text-sm font-semibold text-paid">
              Check answers against the marking scheme before publishing.
            </p>
          ) : null}
          {interactive?.widgets ? (
            <p className="mb-2 flex items-start gap-1.5 text-sm text-ink-2">
              <Info aria-hidden size={15} className="mt-0.5 shrink-0" /> Interactive widgets are not used in Practice ({interactive.widgets} dropped).
            </p>
          ) : null}
          {errors.length || warnings.length ? (
            <ul className="mb-3 flex flex-col gap-1 text-sm">
              {[...errors, ...warnings].slice(0, 80).map((i, idx) => (
                <li key={idx} className={`flex items-start gap-1.5 ${i.level === "error" ? "text-margin" : "text-paid"}`}>
                  {i.level === "error" ? <XCircle aria-hidden size={15} className="mt-0.5 shrink-0" /> : <AlertTriangle aria-hidden size={15} className="mt-0.5 shrink-0" />}
                  <span>
                    {i.line ? <b>Line {i.line}: </b> : null}
                    {i.message}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-3 flex items-center gap-1.5 text-sm text-free">
              <CheckCircle2 aria-hidden size={15} /> No problems found
            </p>
          )}

          {preview.questions.length ? (
            <div className="max-h-[60vh] overflow-auto rounded-lg border border-line">
              <table className="w-full border-collapse text-left text-xs [&_td]:border-b [&_td]:border-line [&_td]:p-2 [&_td]:align-top">
                <tbody>
                  {preview.questions.map((q) => (
                    <tr key={q.n}>
                      <td className="w-10 font-bold">Q{q.n}</td>
                      <td className="mcq-html min-w-48">
                        <div dangerouslySetInnerHTML={{ __html: q.text }} />
                        {q.images ? <p className="mt-1 text-ink-2">🖼 {q.images} image(s) — stored on save</p> : null}
                      </td>
                      <td className="min-w-40">
                        <ol className={q.options.every((o) => isBlankChoice(o.text)) ? "flex flex-wrap gap-2" : "flex flex-col gap-0.5"}>
                          {q.options.map((o) => (
                            <li key={o.key} className={q.answer === "0" || o.key === q.answer ? "font-bold text-free" : ""}>
                              ({o.key}) {!isBlankChoice(o.text) && <div className="mcq-html inline-block" dangerouslySetInnerHTML={{ __html: o.text }} />}
                              {q.answer === "0" || o.key === q.answer ? " ✓" : ""}
                            </li>
                          ))}
                        </ol>
                        {q.answer == null ? <p className="font-bold text-margin">No answer</p> : null}
                      </td>
                      <td className="mcq-html min-w-40 text-ink-2">{q.explanation ? <div dangerouslySetInnerHTML={{ __html: q.explanation }} /> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={secondaryButtonClass} disabled={errors.length > 0 || busy !== null} onClick={() => save(false)}>
              Save draft
            </button>
            <button type="button" className={buttonClass} disabled={errors.length > 0 || !preview.canPublish || busy !== null} onClick={() => save(true)}>
              {busy === "save" ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              Publish
            </button>
          </div>
          {!preview.canPublish && errors.length === 0 ? <p className="mt-2 text-xs text-paid">Every question needs an answer before it can be published.</p> : null}
        </Card>
      ) : null}
    </div>
  );
}
