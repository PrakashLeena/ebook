"use client";

import { BookOpen, ShoppingCart } from "lucide-react";
import { useEffect, useState } from "react";

import type { Lang } from "@/shared/i18n/locales";

/** Refetch ownership at most once a minute within one tab (store grid, book page, navigations). */
const OWNED_TTL_MS = 60_000;
let owned: { at: number; ids: Promise<ReadonlySet<string>> } | null = null;

/**
 * Resource ids the signed-in student owns, from GET /api/library (private, no-store). Fetched
 * after hydration so store and book pages stay ISR-cached; anonymous visitors get 401 → none.
 */
function ownedIds(): Promise<ReadonlySet<string>> {
  if (!owned || Date.now() - owned.at > OWNED_TTL_MS) {
    const ids = fetch("/api/library", { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return new Set<string>();
        const body = (await res.json()) as { items?: { resourceId?: unknown }[] };
        return new Set((body.items ?? []).map((i) => i.resourceId).filter((id): id is string => typeof id === "string"));
      })
      .catch(() => new Set<string>());
    owned = { at: Date.now(), ids };
  }
  return owned.ids;
}

type Props = { lang: Lang; id: string; buyLabel: string; openLabel: string; className: string; iconSize?: number };

/**
 * "Buy" (→ checkout) for everyone on first paint; switches to "Open in Library" once the
 * signed-in student's library says they own `id`.
 */
export function BuyOrOpen({ lang, id, buyLabel, openLabel, className, iconSize = 18 }: Props) {
  const [isOwned, setOwned] = useState(false);

  useEffect(() => {
    let live = true;
    void ownedIds().then((ids) => {
      if (live) setOwned(ids.has(id));
    });
    return () => {
      live = false;
    };
  }, [id]);

  if (isOwned) {
    return (
      <a href={`/${lang}/library/${id}`} className={`btn-primary ${className}`}>
        <BookOpen aria-hidden size={iconSize} />
        {openLabel}
      </a>
    );
  }
  return (
    <a href={`/${lang}/checkout/${id}`} rel="nofollow" className={`btn-primary bg-paid text-white hover:bg-paid ${className}`}>
      <ShoppingCart aria-hidden size={iconSize} />
      {buyLabel}
    </a>
  );
}
