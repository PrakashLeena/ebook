"use client";

import { BookOpen, ShoppingCart } from "lucide-react";
import { useEffect, useState } from "react";

import { loadMe } from "@/components/account/me-store";
import type { Lang } from "@/shared/i18n/locales";

type OwnedState = { signedIn: boolean; ids: ReadonlySet<string> };

/**
 * Resource ids the signed-in student owns — from the shared me-store (the page's single
 * GET /api/me?include=owned,saved, cached 60 s; docs/16 F4). Loaded after hydration so store and
 * book pages stay ISR-cached.
 */
export async function ownedState(): Promise<OwnedState> {
  const me = await loadMe();
  return me.signedIn ? { signedIn: true, ids: new Set(me.owned) } : { signedIn: false, ids: new Set<string>() };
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
