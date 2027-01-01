"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { syncElaboration } from "./ElabPracticeToggle";
import { useAdminToast } from "./AdminToast";
import { secondaryButtonClass } from "./ui";

/**
 * One click to make every not-yet-synced elaboration on this page available in MCQ Practice
 * (stripped to MCQ content). Each one still has its own ON/OFF switch afterwards.
 */
export function ElabPracticeSyncAll({ items }: { items: { id: string; title: string }[] }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return null;

  async function run() {
    let done = 0;
    const failed: string[] = [];
    for (const it of items) {
      setBusy(`${done + failed.length + 1}/${items.length}`);
      const r = await syncElaboration(it.id, false);
      if (r.ok) done++;
      else failed.push(`${it.title}: ${r.error}`);
    }
    setBusy(null);
    toast(`Synced ${done} to MCQ Practice${failed.length ? `; ${failed.length} failed — ${failed[0]}` : ""}`, failed.length ? { tone: "error" } : undefined);
    router.refresh();
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <button type="button" className={secondaryButtonClass} disabled={busy !== null} onClick={() => void run()}>
        {busy ? <Loader2 aria-hidden size={14} className="animate-spin" /> : null}
        {busy ? `Syncing ${busy}…` : `Add ${items.length} elaboration${items.length === 1 ? "" : "s"} to MCQ Practice`}
      </button>
      <span className="text-xs text-ink-2">Only the MCQ content is copied; the elaboration itself is untouched.</span>
    </div>
  );
}
