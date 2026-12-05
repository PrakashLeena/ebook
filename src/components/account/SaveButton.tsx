"use client";

import { Heart, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  id: string;
  initialSaved: boolean;
  /** The student can open the item (free, or owned): otherwise a lock, "Buy to save". */
  canSave: boolean;
  labels: { save: string; saved: string; buyToSave: string; remove?: string };
  /** "remove": the Saved page's button (refreshes the list after removing). */
  variant?: "heart" | "remove";
  className?: string;
};

/** Save / unsave via PUT / DELETE /api/saved/[id] (docs/13 B5). Optimistic, reverts on failure. */
export function SaveButton({ id, initialSaved, canSave, labels, variant = "heart", className = "" }: Props) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  if (!canSave) {
    return (
      <span title={labels.buyToSave} className={`save-btn save-btn--locked ${className}`}>
        <Lock aria-hidden size={15} />
        <span className="sr-only">{labels.buyToSave}</span>
      </span>
    );
  }

  async function toggle() {
    if (busy) return;
    const next = variant === "remove" ? false : !saved;
    setBusy(true);
    setSaved(next);
    const res = await fetch(`/api/saved/${id}`, { method: next ? "PUT" : "DELETE", credentials: "same-origin" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setSaved(!next);
      return;
    }
    if (variant === "remove") router.refresh();
  }

  if (variant === "remove") {
    return (
      <button type="button" onClick={() => void toggle()} disabled={busy} className={`text-sm font-semibold text-ink-2 underline underline-offset-2 ${className}`}>
        {labels.remove ?? labels.saved}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={saved}
      aria-label={saved ? labels.saved : labels.save}
      title={saved ? labels.saved : labels.save}
      className={`save-btn ${saved ? "save-btn--on" : ""} ${className}`}
    >
      <Heart aria-hidden size={16} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
