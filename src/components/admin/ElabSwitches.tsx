"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";

/** "elaborations" = HTML notes/videos (PATCH /api/admin/elaborations/[id]); "actions" = PDFs (bulk resource actions). */
type Props = { id: string; title: string; isPaid: boolean; published: boolean; priceCents: number | null; via?: "elaborations" | "actions" };

/** One labelled on/off switch; flips at once (optimistic), the request follows. */
function Switch({ on, busy, label, onLabel, offLabel, onToggle }: { on: boolean; busy: boolean; label: string; onLabel: string; offLabel: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-busy={busy}
      onClick={onToggle}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-1 text-xs font-bold text-ink-2"
    >
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-free" : "bg-line"}`}>
        <i className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${on ? "left-4.5" : "left-0.5"}`} />
      </span>
      {on ? onLabel : offLabel}
      {busy ? <Loader2 aria-hidden size={12} className="animate-spin" /> : null}
    </button>
  );
}

/**
 * Paid/Free and Published switches of an elaboration row (docs/15 P1.1): optimistic, saved through
 * PATCH /api/admin/elaborations/[id] (audited server-side), toast with Undo; reverts on error.
 */
export function ElabSwitches({ id, title, isPaid: paid0, published: pub0, priceCents, via = "elaborations" }: Props) {
  const router = useRouter();
  const toast = useAdminToast();
  const [isPaid, setPaid] = useState(paid0);
  const [published, setPublished] = useState(pub0);
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState<"paid" | "published" | null>(null);

  async function patch(body: Record<string, unknown>, revert: () => void, message: string, undo: () => void) {
    setPending("isPaid" in body ? "paid" : "published");
    const res =
      via === "actions"
        ? await adminApi("POST", "/api/admin/resources/actions", {
            ids: [id],
            action: "isPaid" in body ? (body.isPaid ? "makePaid" : "makeFree") : body.status === "published" ? "publish" : "unpublish",
          })
        : await adminApi("PATCH", `/api/admin/elaborations/${id}`, body);
    setPending(null);
    if (!res.ok) {
      revert();
      return toast(`${title}: ${describeError(res)}`, { tone: "error" });
    }
    toast(message, { undo });
    startTransition(() => router.refresh());
  }

  const setPaidTo = (next: boolean) => {
    const prev = isPaid;
    setPaid(next);
    void patch({ isPaid: next }, () => setPaid(prev), next ? `Now paid${priceCents ? ` (Rs ${priceCents / 100})` : ""}` : "Now free", () => setPaidTo(prev));
  };
  const setPublishedTo = (next: boolean) => {
    const prev = published;
    setPublished(next);
    void patch({ status: next ? "published" : "draft" }, () => setPublished(prev), next ? "Published" : "Unpublished (draft)", () => setPublishedTo(prev));
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <Switch on={isPaid} busy={pending === "paid"} label={`Paid: ${title}`} onLabel="Paid" offLabel="Free" onToggle={() => setPaidTo(!isPaid)} />
      <Switch on={published} busy={pending === "published"} label={`Published: ${title}`} onLabel="Published" offLabel="Draft" onToggle={() => setPublishedTo(!published)} />
    </div>
  );
}
