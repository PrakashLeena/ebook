"use client";

import { BookOpen, ShoppingCart } from "lucide-react";
import { useEffect, useState } from "react";

import type { Lang } from "@/shared/i18n/locales";

/** Refetch ownership at most once a minute within one tab (store grid, book page, navigations). */
const OWNED_TTL_MS = 60_000;
type OwnedState = { signedIn: boolean; ids: ReadonlySet<string> };
let owned: { at: number; state: Promise<OwnedState> } | null = null;

/**
 * Resource ids the signed-in student owns, from GET /api/me/owned (private, no-store; always 200,
 * so anonymous visitors get no console error). Fetched after hydration so store and book pages
 * stay ISR-cached.
 */
export function ownedState(): Promise<OwnedState> {
  if (!owned || Date.now() - owned.at > OWNED_TTL_MS) {
    const none: OwnedState = { signedIn: false, ids: new Set<string>() };
    const state = fetch("/api/me/owned", { cache: "no-store", credentials: "same-origin" })
      .then(async (res): Promise<OwnedState> => {
        if (!res.ok) return none;
        const body = (await res.json()) as { signedIn?: unknown; ids?: unknown };
        return {
          signedIn: body.signedIn === true,
          ids: new Set(Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string") : []),
        };
      })
      .catch(() => none);
    owned = { at: Date.now(), state };
  }
  return owned.state;
}

const ownedIds = async () => (await ownedState()).ids;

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
