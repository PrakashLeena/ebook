"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { prepareMcqSource } from "@/lib/mcq/prepare";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";

type ElabPracticeProps = {
  id: string;
  title: string;
  /** "published" = shown in MCQ Practice, "draft" = synced but hidden, null = never synced. */
  state: "published" | "draft" | null;
  /** Why this elaboration can't be shown in Practice (paid, grade level…). */
  blocked?: string;
};

/** Read the elaboration HTML, strip it down to the MCQ content in THIS browser, and publish the set. */
export async function syncElaboration(id: string, resync: boolean): Promise<{ ok: true; questions: number } | { ok: false; error: string }> {
  if (!resync) {
    const shown = await adminApi<{ needsSource?: boolean }>("POST", `/api/admin/elaborations/${id}/practice`, { enabled: true });
    if (!shown.ok) return { ok: false, error: describeError(shown) };
    if (!shown.data.needsSource) return { ok: true, questions: 0 };
  }
  const src = await adminApi<{ html: string }>("GET", `/api/admin/elaborations/${id}/practice`);
  if (!src.ok) return { ok: false, error: describeError(src) };
  const prepared = await prepareMcqSource(src.data.html);
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const saved = await adminApi<{ questions: number }>("POST", `/api/admin/elaborations/${id}/practice`, { enabled: true, upload: prepared.data, resync: true });
  if (!saved.ok) return { ok: false, error: describeError(saved) };
  return { ok: true, questions: saved.data.questions };
}

/** Per-elaboration "Show in MCQ Practice" switch (+ re-sync when on). */
export function ElabPracticeToggle({ id, title, state, blocked }: ElabPracticeProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const [on, setOn] = useState(state === "published");
  const [busy, setBusy] = useState(false);

  async function change(next: boolean, resync = false) {
    setBusy(true);
    if (next) {
      const r = await syncElaboration(id, resync);
      setBusy(false);
      if (!r.ok) return toast(`${title}: ${r.error}`, { tone: "error" });
      setOn(true);
      toast(resync ? `Re-synced (${r.questions} questions)` : "Shown in MCQ Practice");
    } else {
      const r = await adminApi("POST", `/api/admin/elaborations/${id}/practice`, { enabled: false });
      setBusy(false);
      if (!r.ok) return toast(`${title}: ${describeError(r)}`, { tone: "error" });
      setOn(false);
      toast("Hidden from MCQ Practice");
    }
    router.refresh();
  }

  if (blocked) return <span className="text-xs text-ink-2" title={blocked}>Practice: n/a</span>;
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`Show in MCQ Practice: ${title}`}
        disabled={busy}
        onClick={() => void change(!on)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-xs font-bold text-ink-2 disabled:opacity-60"
      >
        <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-free" : "bg-line"}`}>
          <i className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${on ? "left-4.5" : "left-0.5"}`} />
        </span>
        {on ? "In Practice" : "Not in Practice"}
        {busy ? <Loader2 aria-hidden size={12} className="animate-spin" /> : null}
      </button>
      {on ? (
        <button type="button" disabled={busy} onClick={() => void change(true, true)} aria-label={`Re-sync Practice from the current HTML: ${title}`} title="Re-sync from the current HTML" className="grid size-8 place-items-center rounded-full text-ink-2 disabled:opacity-60">
          <RefreshCw aria-hidden size={14} />
        </button>
      ) : null}
    </div>
  );
}
