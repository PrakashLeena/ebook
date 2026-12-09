"use client";

import {
  BookOpen,
  Heart,
  LoaderCircle,
  LogIn,
  LogOut,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import type { Lang } from "@/shared/i18n/locales";
import { initials } from "@/shared/initials";

import { clearMe, useMe } from "./me-store";

type Props = {
  lang: Lang;
  labels: {
    signIn: string;
    menu: string;
    library: string;
    saved: string;
    account: string;
    signOut: string;
  };
};

const WIDE = "(min-width: 640px)";
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** ≥ 640px → anchored popover; below → bottom sheet (docs/19 T1). */
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );

/** Popover position: under the button, right edges aligned, clamped 8px inside the viewport. */
export function popoverLeft(
  btnRight: number,
  width: number,
  viewport: number,
  margin = 8,
): number {
  return Math.min(
    Math.max(margin, btnRight - width),
    viewport - width - margin,
  );
}

/**
 * Header right (docs/13 B5): "Sign in" for visitors; avatar (initials) + first name (≥ 640px) with
 * a menu for signed-in students. A client island on the shared me-store (one GET /api/me per page,
 * cached 60 s — docs/16 F4), so the pages around it stay ISR-cached and opening the menu never
 * waits for the network. Until the state is known, an empty slot of the same size (no layout shift).
 */
export function ProfileMenu({ lang, labels }: Props) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [signingOut, startSignOut] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const wide = useWide();

  // ≥ 640px: fixed position measured from the button, clamped inside the viewport (never cut off).
  useLayoutEffect(() => {
    if (!open || !wide) return;
    const place = () => {
      const b = button.current?.getBoundingClientRect();
      const m = menu.current;
      if (!b || !m) return;
      const vw = document.documentElement.clientWidth;
      m.style.top = `${Math.round(b.bottom + 8)}px`;
      m.style.left = `${Math.round(popoverLeft(b.right, m.offsetWidth, vw))}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [open, wide]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!root.current?.contains(t) && !menu.current?.contains(t))
        setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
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
    const next =
      typeof window === "undefined"
        ? `/${lang}`
        : window.location.pathname + window.location.search;
    const safeNext =
      next.startsWith(`/${lang}/`) && !next.startsWith(`/${lang}/login`)
        ? next
        : `/${lang}/account`;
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
  function signOut() {
    startSignOut(async () => {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => undefined);
      clearMe();
      window.location.replace(`/${lang}`);
    });
  }
  const item =
    "flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[15px] font-semibold text-ink hover:bg-paper";

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={labels.menu}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-10 items-center gap-2 rounded-full border border-line bg-card p-1 pr-1 text-sm font-bold transition-transform duration-100 active:scale-[.97] motion-reduce:transition-none sm:pr-3"
      >
        <span
          aria-hidden
          className="grid size-8 place-items-center rounded-full bg-ink text-[13px] font-extrabold text-white"
        >
          {initials(name, email)}
        </span>
        <span className="hidden max-w-28 truncate sm:inline">{first}</span>
      </button>
      {/* Portalled to <body>: the sticky header's backdrop-filter would otherwise trap position:fixed. */}
      {open && !wide
        ? createPortal(
            <div
              aria-hidden
              className="profile-backdrop"
              onClick={() => setOpen(false)}
            />,
            document.body,
          )
        : null}
      {open
        ? createPortal(
            <div
              ref={menu}
              role="menu"
              aria-label={labels.menu}
              data-layout={wide ? "popover" : "sheet"}
              className="profile-menu z-50 border border-line bg-card p-1.5 shadow-lg"
              onPointerDown={(e) => {
                if (!wide && (e.target as HTMLElement).closest("[data-grip]"))
                  drag.current = { y: e.clientY, dy: 0 };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || !menu.current) return;
                d.dy = Math.max(0, e.clientY - d.y);
                menu.current.style.transform = `translateY(${d.dy}px)`;
              }}
              onPointerUp={() => {
                const d = drag.current;
                drag.current = null;
                if (menu.current) menu.current.style.transform = "";
                if (d && d.dy > 80) setOpen(false); // drag down to close
              }}
            >
              {!wide ? (
                <span data-grip aria-hidden className="profile-menu__grip" />
              ) : null}
              <p className="truncate px-3 pt-1.5 text-sm font-bold text-ink">
                {name}
              </p>
              <p className="truncate px-3 pb-2 text-xs text-ink-2">{email}</p>
              {/* Client-side navigation with prefetch (docs/16 F4): the loading skeleton shows at once. */}
              <Link
                role="menuitem"
                href={`/${lang}/library`}
                prefetch
                onClick={() => setOpen(false)}
                className={item}
              >
                <BookOpen aria-hidden size={17} />
                {labels.library}
              </Link>
              <Link
                role="menuitem"
                href={`/${lang}/library/saved`}
                prefetch
                onClick={() => setOpen(false)}
                className={item}
              >
                <Heart aria-hidden size={17} />
                {labels.saved}
              </Link>
              <Link
                role="menuitem"
                href={`/${lang}/account`}
                prefetch
                onClick={() => setOpen(false)}
                className={item}
              >
                <UserRound aria-hidden size={17} />
                {labels.account}
              </Link>
              <button
                role="menuitem"
                type="button"
                onClick={signOut}
                disabled={signingOut}
                aria-busy={signingOut}
                className={`${item} w-full text-left`}
              >
                {signingOut ? (
                  <LoaderCircle
                    aria-hidden
                    size={17}
                    className="animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <LogOut aria-hidden size={17} />
                )}
                {labels.signOut}
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
