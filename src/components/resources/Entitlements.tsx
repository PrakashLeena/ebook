"use client";

import { Download } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

type Owned = Map<string, number>; // resourceId → downloads left

const EntitlementsContext = createContext<Owned | null>(null);

/**
 * Pages stay ISR-cached and public; ownership is fetched per visitor on the client
 * (GET /api/me/entitlements?ids=…) so paid rows can swap Buy → Download.
 */
export function EntitlementsProvider({ paidIds, children }: { paidIds: string[]; children: ReactNode }) {
  const [owned, setOwned] = useState<Owned | null>(null);
  const key = paidIds.join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    fetch(`/api/me/entitlements?ids=${key}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { owned?: { id: string; downloadsLeft: number }[] } | null) => {
        if (!cancelled && data?.owned) setOwned(new Map(data.owned.map((o) => [o.id, o.downloadsLeft])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key]);

  return <EntitlementsContext.Provider value={owned}>{children}</EntitlementsContext.Provider>;
}

export type PaidActionStrings = { buy: string; download: string; owned: string; downloadsLeft: string };

/** Buy (default, and for logged-out visitors) or Download + "N downloads left" when owned. */
export function PaidAction({ id, label, lang, strings }: { id: string; label: string; lang: string; strings: PaidActionStrings }) {
  const owned = useContext(EntitlementsContext);
  const left = owned?.get(id);

  if (left != null) {
    return (
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="text-[11px] font-semibold text-free">{strings.downloadsLeft.replace("{n}", String(left))}</span>
        <a
          href={`/api/download/${id}?lang=${lang}`}
          rel="nofollow"
          aria-label={`${strings.download}: ${label}`}
          className="grid size-11 place-items-center rounded-[10px] bg-free text-white transition-transform duration-150 active:scale-[0.96]"
        >
          <Download aria-hidden size={18} />
        </a>
      </span>
    );
  }

  return (
    <a
      href={`/${lang}/checkout/${id}`}
      rel="nofollow"
      className="grid min-h-11 shrink-0 place-items-center rounded-[10px] bg-paid px-3 text-[13px] font-bold text-white transition-transform duration-150 active:scale-[0.96]"
    >
      {strings.buy}
    </a>
  );
}
