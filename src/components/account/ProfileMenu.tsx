"use client";

import { BookOpen, Heart, LogIn, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { Lang } from "@/shared/i18n/locales";
import { initials } from "@/shared/initials";

type Me = { signedIn: false } | { signedIn: true; profile: { name: string; email: string } };

type Props = {
  lang: Lang;
  labels: { signIn: string; menu: string; library: string; saved: string; account: string; signOut: string };
};

/**
 * Header right (docs/13 B5): "Sign in" for visitors; avatar (initials) + first name (≥ 640px) with
 * a menu for signed-in students. A client island on GET /api/me (always 200), so the pages around
 * it stay ISR-cached. Until /api/me answers, an empty slot of the same size (no layout shift).
 */
export function ProfileMenu({ lang, labels }: Props) {
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/me", { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => (res.ok ? ((await res.json()) as Me) : { signedIn: false as const }))
      .catch(() => ({ signedIn: false as const }))
      .then((m) => {
        if (live) setMe(m);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!me) return <span aria-hidden className="profile-slot" />;

  if (!me.signedIn) {
    const next = typeof window === "undefined" ? `/${lang}` : window.location.pathname + window.location.search;
    const safeNext = next.startsWith(`/${lang}/`) && !next.startsWith(`/${lang}/login`) ? next : `/${lang}/account`;
    return (
      <a
        href={`/${lang}/login?next=${encodeURIComponent(safeNext)}`}
        rel="nofollow"
        className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-2.5 text-sm font-bold text-ink hover:border-ink-2 sm:px-3.5"
      >
        <LogIn aria-hidden size={17} />
        <span className="sr-only sm:not-sr-only">{labels.signIn}</span>
      </a>
    );
  }

  const { name, email } = me.profile;
  const first = name.trim().split(/\s+/)[0] || email.split("@")[0];
  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => undefined);
    window.location.replace(`/${lang}`);
  }
  const item = "flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[15px] font-semibold text-ink hover:bg-paper";

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={labels.menu}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-10 items-center gap-2 rounded-full border border-line bg-card p-1 pr-1 text-sm font-bold sm:pr-3"
      >
        <span aria-hidden className="grid size-8 place-items-center rounded-full bg-ink text-[13px] font-extrabold text-white">
          {initials(name, email)}
        </span>
        <span className="hidden max-w-28 truncate sm:inline">{first}</span>
      </button>
      {open ? (
        <div role="menu" className="profile-menu absolute right-0 z-40 mt-2 w-60 rounded-xl border border-line bg-card p-1.5 shadow-lg">
          <p className="truncate px-3 pt-1.5 pb-2 text-xs text-ink-2">{email}</p>
          <a role="menuitem" href={`/${lang}/library`} className={item}>
            <BookOpen aria-hidden size={17} />
            {labels.library}
          </a>
          <a role="menuitem" href={`/${lang}/library/saved`} className={item}>
            <Heart aria-hidden size={17} />
            {labels.saved}
          </a>
          <a role="menuitem" href={`/${lang}/account`} className={item}>
            <UserRound aria-hidden size={17} />
            {labels.account}
          </a>
          <button role="menuitem" type="button" onClick={() => void signOut()} className={`${item} w-full text-left`}>
            <LogOut aria-hidden size={17} />
            {labels.signOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}
