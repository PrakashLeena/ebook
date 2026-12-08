"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useAdminToast } from "./AdminToast";
import { DeleteResourcesModal } from "./DeleteResourcesModal";
import { secondaryButtonClass } from "./ui";

/** Hard deletes that didn't finish (docs/18 S1): archived records with deleteError + Retry. */
export function DeleteFailures({ items }: { items: { id: string; title: string; error: string; at?: string }[] }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [retry, setRetry] = useState<string[] | null>(null);
  if (items.length === 0) return null;
  return (
    <section className="mb-3 rounded-xl border border-margin/40 bg-margin/5 p-3 text-sm" aria-labelledby="delete-failures">
      <h2 id="delete-failures" className="flex items-center gap-2 font-bold text-margin">
        <AlertTriangle aria-hidden size={16} />
        {items.length} delete{items.length === 1 ? "" : "s"} did not finish — files may still be in storage
      </h2>
      <ul className="mt-2 space-y-2">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-60">
              <b className="break-words">{i.title}</b>
              <span className="block text-xs text-ink-2">{i.error}</span>
            </span>
            <button type="button" className={secondaryButtonClass} onClick={() => setRetry([i.id])}>
              <RotateCw aria-hidden size={14} />
              Retry
            </button>
          </li>
        ))}
      </ul>
      {items.length > 1 ? (
        <button type="button" className={`${secondaryButtonClass} mt-2`} onClick={() => setRetry(items.map((i) => i.id))}>
          Retry all
        </button>
      ) : null}
      {retry ? (
        <DeleteResourcesModal
          ids={retry}
          onClose={() => setRetry(null)}
          onDone={(results) => {
            const ok = results.filter((r) => r.ok).length;
            toast(`Deleted ${ok} of ${results.length}`, { tone: ok === results.length ? undefined : "error" });
            startTransition(() => router.refresh());
          }}
        />
      ) : null}
    </section>
  );
}
