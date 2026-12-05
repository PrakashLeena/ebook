"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { adminApi, describeError } from "./adminApi";
import { buttonClass, inputClass, secondaryButtonClass, StatusBadge, TableWrap } from "./ui";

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
  downloads: number;
};

type Action = "publish" | "unpublish" | "archive" | "setPrice" | "makeFree" | "makePaid";

/** Resource list with checkboxes + bulk publish / unpublish / archive / set price; when the list is
 *  filtered to Elaborations, also bulk Make free / Make paid (docs/13 B2 — audited server-side). */
export function ResourceTable({ rows, elaborations = false }: { rows: ResourceTableRow[]; elaborations?: boolean }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function run(action: Action) {
    if (action === "archive" && !window.confirm(`Archive ${selected.size} resource(s)? They disappear from the site.`)) return;
    if (action === "makeFree" && !window.confirm(`Make ${selected.size} elaboration(s) free? Signed-in students can then open them without buying.`)) return;
    // Make paid: the typed price, or the category default (Rs 500) when the box is empty.
    const priceCents = action === "setPrice" || (action === "makePaid" && price !== "") ? Math.round(Number(price) * 100) : undefined;
    if ((action === "setPrice" || (action === "makePaid" && price !== "")) && !(priceCents && priceCents >= 100)) return setMessage("Enter a price of at least Rs. 1.");
    setBusy(true);
    const res = await adminApi<{ matched: number; changed: number }>("POST", "/api/admin/resources/actions", {
      ids: [...selected],
      action,
      ...(priceCents ? { priceCents } : {}),
    });
    setBusy(false);
    if (!res.ok) return setMessage(describeError(res));
    setMessage(`${res.data.changed} of ${res.data.matched} changed.`);
    setSelected(new Set());
    router.refresh();
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ink-2">{selected.size} selected</span>
        <button type="button" className={secondaryButtonClass} disabled={busy || !selected.size} onClick={() => run("publish")}>
          Publish
        </button>
        <button type="button" className={secondaryButtonClass} disabled={busy || !selected.size} onClick={() => run("unpublish")}>
          Unpublish
        </button>
        <button type="button" className={secondaryButtonClass} disabled={busy || !selected.size} onClick={() => run("archive")}>
          Archive
        </button>
        <span className="flex items-center gap-1">
          <input className={`${inputClass} w-28`} type="number" min={1} placeholder="Rs." value={price} onChange={(e) => setPrice(e.target.value)} />
          <button type="button" className={buttonClass} disabled={busy || !selected.size} onClick={() => run("setPrice")}>
            Set price
          </button>
        </span>
        {elaborations ? (
          <>
            <button type="button" className={secondaryButtonClass} disabled={busy || !selected.size} onClick={() => run("makeFree")}>
              Make free
            </button>
            <button type="button" className={secondaryButtonClass} disabled={busy || !selected.size} onClick={() => run("makePaid")} title="Uses the price box, or the category default">
              Make paid
            </button>
          </>
        ) : null}
        {message ? <span className="text-ink-2">{message}</span> : null}
      </div>
      <TableWrap>
        <thead>
          <tr>
            <th>
              <input
                type="checkbox"
                aria-label="Select all"
                checked={rows.length > 0 && selected.size === rows.length}
                onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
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
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <input type="checkbox" aria-label={`Select ${r.title}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
              </td>
              <td className="max-w-[320px]">
                <Link className="font-semibold underline" href={`/admin/resources/${r.id}`}>
                  {r.title}
                </Link>
              </td>
              <td>{r.medium}</td>
              <td>{r.subject}</td>
              <td>{r.category}</td>
              <td>{r.year ?? ""}</td>
              <td>{r.part}</td>
              <td>
                <StatusBadge status={r.status} />
              </td>
              <td className="whitespace-nowrap">{r.price || "Free"}</td>
              <td>{r.downloads}</td>
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={10} className="text-center text-ink-2">
                No resources match these filters.
              </td>
            </tr>
          ) : null}
        </tbody>
      </TableWrap>
    </div>
  );
}
