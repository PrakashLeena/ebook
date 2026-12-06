"use client";

import { CheckCircle2, FileUp, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";

import { browserAudioDuration, elabMimeOf, formatMb, sha256File, type UploadProgress, type UploadRef, uploadToTmp } from "./upload";

export type DropResult = { ref: UploadRef; fileName: string; durationSec?: number };

type State =
  | { phase: "idle" }
  | { phase: "hashing"; file: File }
  | { phase: "uploading"; file: File; p: UploadProgress }
  | { phase: "done"; file: File }
  | { phase: "error"; file?: File; message: string };

/**
 * One elaboration file (docs/15 P1.2): pick or drop → sha256 in the browser → presigned PUT to
 * uploads/tmp/ with a progress bar, MB/s, Cancel and Retry. Reports the upload ref upward.
 */
export function ElabFileDrop({
  label,
  kind,
  maxBytes,
  hint,
  current,
  onChange,
}: {
  label: string;
  kind: "html" | "audio";
  maxBytes: number;
  hint?: string;
  /** What is stored now (edit form). */
  current?: string;
  onChange: (result: DropResult | null) => void;
}) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const [over, setOver] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const accept = kind === "html" ? ".html,.htm,text/html" : ".m4a,.mp3,.aac,.ogg,audio/*";

  async function start(file: File) {
    onChange(null);
    const mime = elabMimeOf(file.name);
    const okType = kind === "html" ? mime === "text/html" : mime != null && mime !== "text/html";
    if (!okType) return setState({ phase: "error", message: kind === "html" ? "Choose an .html file" : "Choose an .mp3, .m4a, .aac or .ogg file" });
    if (file.size > maxBytes) return setState({ phase: "error", message: `Too large — the limit is ${formatMb(maxBytes)}` });
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      setState({ phase: "hashing", file });
      const [sha, durationSec] = await Promise.all([sha256File(file), kind === "audio" ? browserAudioDuration(file) : Promise.resolve(undefined)]);
      if (ctl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      setState({ phase: "uploading", file, p: { loaded: 0, total: file.size, bytesPerSec: 0 } });
      const ref = await uploadToTmp(file, mime!, sha, (p) => setState({ phase: "uploading", file, p }), ctl.signal);
      setState({ phase: "done", file });
      onChange({ ref, fileName: file.name, durationSec });
    } catch (err) {
      const cancelled = err instanceof DOMException && err.name === "AbortError";
      setState(cancelled ? { phase: "idle" } : { phase: "error", file, message: err instanceof Error ? err.message : "Upload failed" });
    } finally {
      abort.current = null;
    }
  }

  const reset = () => {
    abort.current?.abort();
    setState({ phase: "idle" });
    onChange(null);
  };
  const file = "file" in state ? state.file : undefined;
  const pct = state.phase === "uploading" ? Math.round((state.p.loaded / Math.max(1, state.p.total)) * 100) : state.phase === "done" ? 100 : 0;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void start(f);
      }}
      className={`flex flex-col gap-2 rounded-xl border-2 border-dashed p-3 text-sm ${over ? "border-free bg-free-tint" : "border-line"}`}
    >
      <label className="flex cursor-pointer items-center gap-2 font-semibold text-ink">
        <FileUp aria-hidden size={20} className="shrink-0" />
        <span className="min-w-0 flex-1">{label}</span>
        <input type="file" accept={accept} className="sr-only" onChange={(e) => e.target.files?.[0] && void start(e.target.files[0])} />
        <span className="rounded-lg border border-line bg-card px-2.5 py-1 text-xs">Choose…</span>
      </label>
      {hint ? <p className="text-xs text-ink-2">{hint}</p> : null}
      {current && !file ? <p className="truncate text-xs text-ink-2">Current: {current}</p> : null}

      {file ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs">
            {state.phase === "done" ? <CheckCircle2 aria-hidden size={15} className="shrink-0 text-free" /> : null}
            <b className="min-w-0 flex-1 truncate text-ink">{file.name}</b>
            <span className="shrink-0 text-ink-2">{formatMb(file.size)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <i className="block h-full bg-free transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <span className="flex-1">
              {state.phase === "hashing"
                ? "Checking file…"
                : state.phase === "uploading"
                  ? `${pct}% · ${(state.p.bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`
                  : state.phase === "done"
                    ? "Uploaded — it is checked when you save"
                    : null}
            </span>
            {state.phase === "hashing" || state.phase === "uploading" ? (
              <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-margin hover:bg-margin/10">
                <X aria-hidden size={13} /> Cancel
              </button>
            ) : state.phase === "done" ? (
              <button type="button" onClick={reset} className="rounded-md px-1.5 py-0.5 font-semibold hover:bg-paper">
                Remove
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.phase === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-margin/10 p-2 text-xs text-margin">
          <span className="flex-1">{state.message}</span>
          {state.file ? (
            <button type="button" onClick={() => void start(state.file!)} className="inline-flex items-center gap-1 font-semibold underline">
              <RotateCcw aria-hidden size={13} /> Retry
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
