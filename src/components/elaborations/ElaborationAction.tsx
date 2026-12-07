"use client";

import { BookOpen, LogIn, ShoppingCart } from "lucide-react";
import { useEffect, useState } from "react";

import { ownedState } from "@/components/store/BuyOrOpen";
import type { Lang } from "@/shared/i18n/locales";
import { elaborationViewerUrl } from "@/shared/urls";

type Props = {
  lang: Lang;
  id: string;
  isPaid: boolean;
  /** The teaser page itself: where sign-in comes back to. */
  path: string;
  labels: { signIn: string; buy: string; open: string };
  className: string;
};

/**
 * The teaser's one action (docs/14 R2). First paint (ISR, anonymous): "Sign in to open" for a free
 * elaboration, "Buy" for a paid one. After hydration, the shared me-store (GET /api/me?include=owned,saved) decides: signed in → Open
 * (free, or paid and owned); signed in but not owned → Buy.
 */
export function ElaborationAction({ lang, id, isPaid, path, labels, className }: Props) {
  const [state, setState] = useState<{ signedIn: boolean; owned: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    void ownedState().then((s) => {
      if (live) setState({ signedIn: s.signedIn, owned: s.ids.has(id) });
    });
    return () => {
      live = false;
    };
  }, [id]);

  const canOpen = state?.signedIn === true && (!isPaid || state.owned);
  if (canOpen) {
    return (
      <a href={elaborationViewerUrl(lang, id)} className={`btn-primary ${className}`}>
        <BookOpen aria-hidden size={18} />
        {labels.open}
      </a>
    );
  }
  if (isPaid) {
    return (
      <a href={`/${lang}/checkout/${id}`} rel="nofollow" className={`btn-primary bg-paid text-white hover:bg-paid ${className}`}>
        <ShoppingCart aria-hidden size={18} />
        {labels.buy}
      </a>
    );
  }
  return (
    <a href={`/${lang}/login?next=${encodeURIComponent(path)}`} rel="nofollow" className={`btn-primary ${className}`}>
      <LogIn aria-hidden size={18} />
      {labels.signIn}
    </a>
  );
}
