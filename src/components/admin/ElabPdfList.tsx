"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
import { DeleteResourcesModal } from "./DeleteResourcesModal";
import { ElabSwitches } from "./ElabSwitches";
import { formatLkr, secondaryButtonClass, StatusBadge } from "./ui";

export type ElabPdfRow = {
  id: string;
  title: string;
  meta: string;
  status: string;
  isPaid: boolean;
  priceCents: number | null;
  pages: number | null;
  activeBuyers: number;
  previewHref: string;
};

/**
 * Elaboration PDFs tab (docs/19 T4): Paid/Free + Publish switches, Edit, Preview, Delete; bulk
 * publish / unpublish / delete. Delete goes through the docs/18 S1 modal (server plan, typed
 * DELETE) and is refused while students still have active access — the row says how many.
 */
export function ElabPdfList({ rows }: { rows: ElabPdfRow[] }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = [...selected];

  async function bulk(action: "publish" | "unpublish") {
    setBusy(true);
    const res = await adminApi<{ changed?: number }>("POST", "/api/admin/resources/actions", { ids, action });
    setBusy(false);
    if (!res.ok) return toast(describeError(res), { tone: "error" });
    toast(`${action === "publish" ? "Published" : "Unpublished"} ${ids.length}`);
    setSelected(new Set());
    startTransition(() => router.refresh());
  }

  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={rows.length > 0 && selected.size === rows.length}
            onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
          />
          Select all
        </label>
        {selected.size > 0 ? (
          <>
            <span className="text-ink-2">{selected.size} selected</span>
            <button type="button" disabled={busy} className={secondaryButtonClass} onClick={() => void bulk("publish")}>
              Publish
            </button>
            <button type="button" disabled={busy} className={secondaryButtonClass} onClick={() => void bulk("unpublish")}>
              Unpublish
            </button>
            <button type="button" disabled={busy} className={`${secondaryButtonClass} !text-margin`} onClick={() => setDeleting(ids)}>
              Delete…
            </button>
          </>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} data-elab-pdf={r.id} className="flex flex-col gap-2 rounded-xl border border-line bg-card p-3 md:flex-row md:items-center">
            <label className="flex min-w-0 flex-1 items-start gap-2">
              <input type="checkbox" className="mt-1" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.title}`} />
              <span className="min-w-0">
                <span className="block truncate font-bold" title={r.title}>
                  {r.title}
                </span>
                <span className="block truncate text-xs text-ink-2">{r.meta}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                  <StatusBadge status={r.status} />
                  {r.isPaid ? <b className="text-paid">{formatLkr(r.priceCents)}</b> : <b className="text-free">Free</b>}
                  {r.pages ? <span>{r.pages} pages</span> : null}
                  {r.activeBuyers > 0 ? (
                    <span className="font-semibold text-ink" title="Delete is blocked while students have active access — unpublish instead, or refund + revoke first">
                      {r.activeBuyers} active buyer{r.activeBuyers === 1 ? "" : "s"}
                    </span>
                  ) : null}
                </span>
              </span>
            </label>
            <ElabSwitches id={r.id} title={r.title} isPaid={r.isPaid} published={r.status === "published"} priceCents={r.priceCents} via="actions" />
            <div className="flex flex-wrap gap-2">
              <Link href={`/admin/resources/${r.id}`} className={secondaryButtonClass}>
                Edit
              </Link>
              <Link href={r.previewHref} className={secondaryButtonClass} prefetch={false} target="_blank">
                Preview
              </Link>
              <button type="button" className={`${secondaryButtonClass} !text-margin`} onClick={() => setDeleting([r.id])}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      {deleting ? (
        <DeleteResourcesModal
          ids={deleting}
          onClose={() => setDeleting(null)}
          onDone={(results) => {
            const ok = results.filter((x) => x.ok).length;
            toast(ok === results.length ? `Deleted ${ok}` : `Deleted ${ok}, ${results.length - ok} blocked — see the list`, { tone: ok === results.length ? undefined : "error" });
            setSelected(new Set());
            startTransition(() => router.refresh());
          }}
        />
      ) : null}
    </>
  );
}
