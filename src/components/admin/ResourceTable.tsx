"use client";

import { ChevronDown, ChevronRight, Loader2, MoreHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
import { DeleteResourcesModal } from "./DeleteResourcesModal";
import { buttonClass, formatLkr, inputClass, secondaryButtonClass, StatusBadge, TableWrap } from "./ui";

export type ResourceTableRow = {
  id: string;
  title: string;
  medium: string;
  level: string;
  subject: string;
  category: string;
  year?: number;
  part: string;
  status: string;
  price: string;
  isPaid: boolean;
  priceCents?: number;
  downloads: number;
  /** docs/19 T5: waiting for `pdf:compress --pending` (compression and/or page images). */
  compressing?: boolean;
};

/** One subject section of the grouped view (docs/20 U7). Rows are only present when the group is open. */
export type ResourceGroup = {
  id: string;
  label: string;
  level: string;
  /** Question papers (marking schemes / answers excluded, docs/20 U1) and all files. */
  papers: number;
  total: number;
  open: boolean;
  /** Link that opens / closes this section (state lives in the URL). */
  toggleHref: string;
  rows: ResourceTableRow[];
  /** "Show more" link when the open group has more rows than loaded. */
  moreHref?: string;
};

type Action = "publish" | "unpublish" | "archive" | "setPrice" | "makeFree" | "makePaid";
type Patch = Partial<Pick<ResourceTableRow, "status" | "isPaid" | "priceCents" | "price">>;

const LABEL: Record<Action, string> = {
  publish: "Published",
  unpublish: "Unpublished",
  archive: "Archived",
  setPrice: "Price set",
  makeFree: "Made free",
  makePaid: "Made paid",
};

/** What a row looks like right after `action` (optimistic; the server stays the source of truth). */
function optimistic(r: ResourceTableRow, action: Action, priceCents?: number): Patch | null {
  switch (action) {
    case "publish":
      return r.status === "published" ? null : { status: "published" };
    case "unpublish":
      return r.status === "draft" ? null : { status: "draft" };
    case "archive":
      return r.status === "archived" ? null : { status: "archived" };
    case "setPrice":
      return r.isPaid && priceCents ? { priceCents, price: formatLkr(priceCents) } : null;
    case "makeFree":
      return r.isPaid ? { isPaid: false, priceCents: undefined, price: "" } : null;
    case "makePaid":
      return r.isPaid ? null : { isPaid: true, ...(priceCents ? { priceCents, price: formatLkr(priceCents) } : { price: "…" }) };
  }
}

/**
 * Resource list with checkboxes + bulk publish / unpublish / archive / set price; when filtered to
 * Elaborations also bulk Make free / Make paid (docs/13 B2 — audited server-side). docs/15 P2:
 * rows change at once (optimistic, reverted on error), the pressed button spins, and publish /
 * unpublish / free / paid get a toast with Undo (which restores each row's previous state).
 * Below 768px the table renders as cards (TableWrap) and the action bar floats above the bottom nav while rows are selected.
 */
export function ResourceTable({ rows, groups, elaborations = false }: { rows: ResourceTableRow[]; groups?: ResourceGroup[]; elaborations?: boolean }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [patches, setPatches] = useState<Record<string, Patch>>({});
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const allRows = groups ? groups.flatMap((g) => g.rows) : rows;
  const patched = (r: ResourceTableRow) => ({ ...r, ...patches[r.id] });
  const view = allRows.filter((r) => !gone.has(r.id)).map(patched);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Send one bulk action for `ids`; returns false (and reverts) on error. */
  async function send(action: Action, ids: string[], priceCents?: number): Promise<boolean> {
    const before = new Map(view.filter((r) => ids.includes(r.id)).map((r) => [r.id, r]));
    const applied: Record<string, Patch> = {};
    for (const r of before.values()) {
      const p = optimistic(r, action, priceCents);
      if (p) applied[r.id] = p;
    }
    setPatches((cur) => {
      const next = { ...cur };
      for (const [id, p] of Object.entries(applied)) next[id] = { ...next[id], ...p };
      return next;
    });
    const res = await adminApi<{ matched: number; changed: number }>("POST", "/api/admin/resources/actions", {
      ids,
      action,
      ...(priceCents ? { priceCents } : {}),
    });
    if (!res.ok) {
      setPatches((cur) => {
        const next = { ...cur };
        for (const id of Object.keys(applied)) {
          const r = before.get(id)!;
          next[id] = { status: r.status, isPaid: r.isPaid, priceCents: r.priceCents, price: r.price };
        }
        return next;
      });
      toast(describeError(res), { tone: "error" });
      return false;
    }
    startTransition(() => router.refresh());
    return true;
  }

  async function run(action: Action) {
    if (action === "archive" && !window.confirm(`Archive ${selected.size} resource(s)? They disappear from the site.`)) return;
    if (action === "makeFree" && !window.confirm(`Make ${selected.size} elaboration(s) free? Signed-in students can then open them without buying.`)) return;
    // Make paid: the typed price, or the category default (Rs 500) when the box is empty.
    const priceCents = action === "setPrice" || (action === "makePaid" && price !== "") ? Math.round(Number(price) * 100) : undefined;
    if ((action === "setPrice" || (action === "makePaid" && price !== "")) && !(priceCents && priceCents >= 100)) return setMessage("Enter a price of at least Rs. 1.");
    setMessage(null);
    const ids = [...selected];
    const prev = view.filter((r) => selected.has(r.id));
    setBusy(action);
    const ok = await send(action, ids, priceCents);
    setBusy(null);
    if (!ok) return;
    setSelected(new Set());
    // Undo restores each row's own previous state (status, or paid + its own price).
    const undo = (() => {
      if (action === "publish") return () => void send("unpublish", prev.filter((r) => r.status === "draft").map((r) => r.id));
      if (action === "unpublish") return () => void send("publish", prev.filter((r) => r.status === "published").map((r) => r.id));
      if (action === "makePaid") return () => void send("makeFree", prev.filter((r) => !r.isPaid).map((r) => r.id));
      if (action === "makeFree")
        return () => {
          const byPrice = new Map<number | undefined, string[]>();
          for (const r of prev.filter((x) => x.isPaid)) byPrice.set(r.priceCents, [...(byPrice.get(r.priceCents) ?? []), r.id]);
          for (const [cents, group] of byPrice) void send("makePaid", group, cents);
        };
      return undefined;
    })();
    toast(`${LABEL[action]}: ${ids.length} item${ids.length === 1 ? "" : "s"}`, { undo });
  }

  const actionButton = (action: Action, label: string, primary = false, title?: string) => (
    <button
      type="button"
      title={title}
      className={primary ? buttonClass : secondaryButtonClass}
      disabled={busy != null || !selected.size}
      aria-busy={busy === action}
      onClick={() => run(action)}
    >
      {busy === action ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
      {label}
    </button>
  );

  const renderTable = (list: ResourceTableRow[]) => (
    <TableWrap>
      <thead>
        <tr>
          <th>
            <input
              type="checkbox"
              aria-label="Select all"
              checked={list.length > 0 && list.every((r) => selected.has(r.id))}
              onChange={(e) =>
                setSelected((cur) => {
                  const next = new Set(cur);
                  for (const r of list) {
 if (e.target.checked) next.add(r.id);
 else next.delete(r.id);
 }
                  return next;
                })
              }
            />
          </th>
          <th>Title</th>
          <th>Medium</th>
          <th>Subject</th>
          <th>Category</th>
          <th>Year</th>
          <th>Part</th>
          <th>Status</th>
          <th>Price</th>
          <th>DLs</th>
          <th>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {list.map((r) => (
          <tr key={r.id}>
            <td>
              <input type="checkbox" aria-label={`Select ${r.title}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
            </td>
            <td className="md:max-w-[320px]">
              <Link className="font-semibold underline" href={`/admin/resources/${r.id}`}>
                {r.title}
              </Link>
            </td>
            <td className="text-xs md:text-sm">{r.medium}</td>
            <td className="text-xs md:text-sm">{r.subject}</td>
            <td className="text-xs md:text-sm">{r.category}</td>
            <td className="text-xs md:text-sm">{r.year ?? ""}</td>
            <td className="text-xs md:text-sm">{r.part}</td>
            <td>
              <StatusBadge status={r.status} />
              {r.compressing ? (
                <span className="ml-1 inline-block rounded-full bg-paid-tint px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-paid" title="Compressing and rendering page images (runs hourly)">
                  Compressing…
                </span>
              ) : null}
            </td>
            <td className="text-xs whitespace-nowrap md:text-sm">{r.price || "Free"}</td>
            <td className="text-xs md:text-sm">
              <span className="md:hidden">↓ </span>
              {r.downloads}
            </td>
            <td className="relative max-md:ml-auto">
              <button
                type="button"
                className="hidden items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-margin hover:bg-margin/10 md:inline-flex"
                onClick={() => setDeleting([r.id])}
              >
                <Trash2 aria-hidden size={14} />
                Delete
              </button>
              <button
                type="button"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg hover:bg-line/40 md:hidden"
                aria-label={`More actions for ${r.title}`}
                aria-haspopup="menu"
                aria-expanded={menu === r.id}
                onClick={() => setMenu(menu === r.id ? null : r.id)}
              >
                <MoreHorizontal aria-hidden size={18} />
              </button>
              {menu === r.id ? (
                <div role="menu" className="absolute right-0 bottom-full z-20 mb-1 w-40 rounded-xl border border-line bg-card p-1 text-sm shadow-lg">
                  <Link role="menuitem" className="block rounded-lg px-3 py-2 hover:bg-line/40" href={`/admin/resources/${r.id}`}>
                    Edit
                  </Link>
                  <button
                    role="menuitem"
                    type="button"
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-margin hover:bg-margin/10"
                    onClick={() => {
                      setMenu(null);
                      setDeleting([r.id]);
                    }}
                  >
                    <Trash2 aria-hidden size={14} />
                    Delete…
                  </button>
                </div>
              ) : null}
            </td>
          </tr>
        ))}
        {list.length === 0 ? (
          <tr>
            <td colSpan={11} className="text-center text-ink-2">
              No resources match these filters.
            </td>
          </tr>
        ) : null}
      </tbody>
    </TableWrap>
  );

  return (
    <div>
      <div
        className={`mb-2 flex flex-wrap items-center gap-2 text-sm max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:z-30 max-md:mb-0 max-md:border-t max-md:border-line max-md:bg-card/95 max-md:px-4 max-md:py-2 max-md:backdrop-blur ${
          selected.size ? "" : "max-md:hidden"
        }`}
      >
        <span className="text-ink-2">{selected.size} selected</span>
        {actionButton("publish", "Publish")}
        {actionButton("unpublish", "Unpublish")}
        {actionButton("archive", "Archive")}
        <button type="button" className={`${secondaryButtonClass} !text-margin`} disabled={busy != null || !selected.size} onClick={() => setDeleting([...selected])}>
          <Trash2 aria-hidden size={15} />
          Delete…
        </button>
        <span className="flex items-center gap-1">
          <input className={`${inputClass} w-24`} type="number" min={1} placeholder="Rs." value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Price (Rs.)" />
          {actionButton("setPrice", "Set price", true)}
        </span>
        {elaborations ? (
          <>
            {actionButton("makeFree", "Make free")}
            {actionButton("makePaid", "Make paid", false, "Uses the price box, or the category default")}
          </>
        ) : null}
        {message ? <span className="text-ink-2">{message}</span> : null}
      </div>
      {groups ? (
        <div className="flex flex-col gap-3" data-resource-groups>
          {groups.length === 0 ? <p className="text-center text-ink-2">No resources match these filters.</p> : null}
          {groups.map((g) => {
            const list = g.rows.filter((r) => !gone.has(r.id)).map(patched);
            const allSelected = list.length > 0 && list.every((r) => selected.has(r.id));
            const Chevron = g.open ? ChevronDown : ChevronRight;
            return (
              <section key={g.id} className="rounded-xl border border-line bg-card" data-resource-group={g.label} data-open={g.open ? "1" : "0"}>
                <header className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <Link href={g.toggleHref} scroll={false} aria-expanded={g.open} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <Chevron aria-hidden size={18} className="shrink-0" />
                    <h2 className="min-w-0 text-base font-extrabold">
                      {g.label} <span className="text-xs font-semibold text-ink-2 uppercase">{g.level}</span>
                    </h2>
                    <span className="ml-auto shrink-0 text-xs text-ink-2" data-group-count>
                      {g.papers} paper{g.papers === 1 ? "" : "s"} · {g.total} file{g.total === 1 ? "" : "s"}
                    </span>
                  </Link>
                  {g.open && list.length ? (
                    <label className="flex min-w-0 items-center gap-1.5 text-xs font-semibold max-md:basis-full">
                      <input
                        type="checkbox"
                        data-select-group
                        checked={allSelected}
                        onChange={(e) =>
                          setSelected((cur) => {
                            const next = new Set(cur);
                            for (const r of list) {
 if (e.target.checked) next.add(r.id);
 else next.delete(r.id);
 }
                            return next;
                          })
                        }
                      />
                      Select all in {g.label}
                    </label>
                  ) : null}
                </header>
                {g.open ? (
                  <div className="px-3 pb-3">
                    {renderTable(list)}
                    {g.moreHref ? (
                      <Link href={g.moreHref} scroll={false} className={`${secondaryButtonClass} mt-2`}>
                        Show more ({list.length} of {g.total})
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : (
        renderTable(view)
      )}
      {deleting ? (
        <DeleteResourcesModal
          ids={deleting}
          onClose={() => setDeleting(null)}
          onDone={(results) => {
            const ok = results.filter((r) => r.ok).map((r) => r.id);
            setGone((cur) => new Set([...cur, ...ok]));
            setSelected((cur) => new Set([...cur].filter((id) => !ok.includes(id))));
            const failed = results.length - ok.length;
            toast(failed ? `Deleted ${ok.length}, ${failed} failed — see the list` : `Deleted ${ok.length} item${ok.length === 1 ? "" : "s"}`, {
              tone: failed ? "error" : undefined,
            });
            startTransition(() => router.refresh());
          }}
        />
      ) : null}
    </div>
  );
}
