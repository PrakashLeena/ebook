"use client";

import { AlertTriangle, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { formatBytes } from "@/lib/format";

import { adminApi, describeError } from "./adminApi";
import { buttonClass, inputClass, secondaryButtonClass } from "./ui";

type PlanItem = {
  id: string;
  title: string;
  slug: string;
  medium: string;
  year?: number;
  status: string;
  sizeBytes: number;
  removes: string[];
  blockers: { elaborations: { id: string; title: string }[]; orders: number; entitlements: number };
  deleteError?: string;
};
type Outcome = { id: string; ok: boolean; title: string; error?: string; objects?: number };

const blocked = (i: PlanItem) => i.blockers.elaborations.length > 0 || i.blockers.orders > 0 || i.blockers.entitlements > 0;

/**
 * Hard-delete confirmation (docs/18 S1): loads the server's delete plan (what is removed, what
 * blocks it), the admin types DELETE, then POST /api/admin/resources/delete. Blocked items are
 * listed with the reason and skipped. Never deletes without the typed confirmation.
 */
export function DeleteResourcesModal({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: (results: Outcome[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [plan, setPlan] = useState<PlanItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Outcome[] | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    let alive = true;
    void adminApi<{ items: PlanItem[] }>("GET", `/api/admin/resources/delete?ids=${ids.join(",")}`).then((res) => {
      if (!alive) return;
      if (res.ok) setPlan(res.data.items);
      else setError(describeError(res));
    });
    return () => {
      alive = false;
    };
  }, [ids]);

  const deletable = plan?.filter((i) => !blocked(i)) ?? [];
  const totalBytes = deletable.reduce((s, i) => s + i.sizeBytes, 0);

  async function confirm() {
    if (typed !== "DELETE" || deletable.length === 0) return;
    setBusy(true);
    setError(null);
    const res = await adminApi<{ results: Outcome[] }>("POST", "/api/admin/resources/delete", { ids: deletable.map((i) => i.id), confirm: "DELETE" });
    setBusy(false);
    if (!res.ok) return setError(describeError(res));
    setResults(res.data.results);
    onDone(res.data.results);
  }

  const close = () => {
    dialog.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-labelledby="delete-title"
      className="m-auto w-[min(640px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
    >
      <div className="flex items-start gap-3 border-b border-line p-4">
        <AlertTriangle aria-hidden className="mt-0.5 shrink-0 text-margin" size={20} />
        <div className="min-w-0 flex-1">
          <h2 id="delete-title" className="text-lg font-bold">
            Delete permanently{ids.length > 1 ? ` (${ids.length})` : ""}
          </h2>
          <p className="text-sm text-ink-2">Removes the database record and every stored file. This cannot be undone.</p>
        </div>
        <button type="button" className="rounded p-1 hover:bg-line/40" aria-label="Close" disabled={busy} onClick={close}>
          <X size={18} aria-hidden />
        </button>
      </div>

      <div className="space-y-3 p-4 text-sm">
        {!plan && !error ? (
          <p className="flex items-center gap-2 text-ink-2">
            <Loader2 aria-hidden size={15} className="animate-spin" /> Checking what will be removed…
          </p>
        ) : null}

        {results ? (
          <ul className="space-y-1" data-testid="delete-results">
            {results.map((r) => (
              <li key={r.id} className={r.ok ? "text-free" : "text-margin"}>
                {r.ok ? `✓ Deleted "${r.title}" (${r.objects ?? 0} file(s))` : `✗ ${r.title}: ${r.error}`}
              </li>
            ))}
          </ul>
        ) : (
          plan?.map((i) => (
            <div key={i.id} className={`rounded-xl border p-3 ${blocked(i) ? "border-margin/50 bg-margin/5" : "border-line"}`}>
              <p className="font-semibold break-words">{i.title}</p>
              <p className="text-xs text-ink-2">
                {[i.year, i.medium.toUpperCase(), formatBytes(i.sizeBytes), i.status].filter(Boolean).join(" · ")}
              </p>
              {i.deleteError ? <p className="mt-1 text-xs text-margin">Last attempt: {i.deleteError}</p> : null}
              {blocked(i) ? (
                <div className="mt-2 text-xs text-margin">
                  <p className="font-bold">Can&apos;t delete — skipped:</p>
                  <ul className="list-disc pl-5">
                    {i.blockers.elaborations.map((e) => (
                      <li key={e.id}>
                        Linked elaboration (unlink first):{" "}
                        <a className="underline" href={`/admin/elaborations/${e.id}`}>
                          {e.title || e.id}
                        </a>
                      </li>
                    ))}
                    {i.blockers.orders ? <li>{i.blockers.orders} order(s) include it</li> : null}
                    {i.blockers.entitlements ? <li>{i.blockers.entitlements} student(s) own it</li> : null}
                  </ul>
                </div>
              ) : (
                <ul className="mt-2 list-disc pl-5 text-xs text-ink-2">
                  {i.removes.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          ))
        )}

        {error ? <p className="text-margin">{error}</p> : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line p-4">
        {results ? (
          <button type="button" className={buttonClass} onClick={close}>
            Done
          </button>
        ) : (
          <>
            <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-xs text-ink-2">
              <span>
                Type <b className="text-ink">DELETE</b> to delete {deletable.length} item{deletable.length === 1 ? "" : "s"}
                {deletable.length ? ` (${formatBytes(totalBytes)})` : ""}
              </span>
              <input
                className={inputClass}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label="Type DELETE to confirm"
                disabled={busy || !plan || deletable.length === 0}
              />
            </label>
            <button type="button" className={secondaryButtonClass} disabled={busy} onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className={`${buttonClass} !bg-margin`}
              disabled={busy || typed !== "DELETE" || deletable.length === 0}
              aria-busy={busy}
              onClick={confirm}
            >
              {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              Delete permanently
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
