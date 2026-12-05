import "server-only";

import { BookOpen, Heart, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { ProfileView } from "@/lib/library/profile";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL, STREAM } from "@/shared/i18n/dictionary";
import { type Lang, LANGS, LEVELS, STREAMS } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { initials } from "@/shared/initials";

const isOne = <T extends string>(list: readonly T[], v: string | undefined): v is T => v != null && (list as readonly string[]).includes(v);

/**
 * Right profile card at ≥ 1024px (docs/13 B5) beside Library, Saved, the elaboration viewer and a
 * subject's Elaborations section. Below 1024px it is hidden: the header menu has the same links.
 */
export function WithProfileAside({ lang, profile, children }: { lang: Lang; profile: ProfileView; children: ReactNode }) {
  const facts = [
    isOne(LANGS, profile.preferredMedium) ? MEDIUM_LABEL[profile.preferredMedium][lang] : undefined,
    isOne(LEVELS, profile.level)
      ? profile.level === "grade" && profile.grade != null
        ? GRADE_LABEL(profile.grade)[lang]
        : LEVEL_SHORT[profile.level][lang]
      : undefined,
    profile.level === "al" && isOne(STREAMS, profile.stream) ? STREAM[profile.stream][lang] : undefined,
  ].filter(Boolean) as string[];
  const link = "flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold hover:bg-paper";
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_272px] lg:items-start lg:gap-8">
      <div className="min-w-0">{children}</div>
      <aside aria-label={t(lang, "profileMenu")} className="profile-aside card sticky top-20 hidden rounded-2xl p-4 lg:block">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-base font-extrabold text-white">
            {initials(profile.name, profile.email)}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-bold">{profile.name || profile.email}</span>
            <span className="block truncate text-xs text-ink-2">{profile.email}</span>
          </span>
        </div>
        {facts.length ? (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {facts.map((f) => (
              <li key={f} className="rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-ink-2">
                {f}
              </li>
            ))}
          </ul>
        ) : null}
        <nav className="mt-3 grid gap-0.5 border-t border-line pt-3">
          <Link href={`/${lang}/library`} className={link}>
            <BookOpen aria-hidden size={16} />
            <span className="flex-1">{t(lang, "myLibrary")}</span>
            <span className="text-xs text-ink-2 tabular-nums">{tf(lang, "ownedCount", { n: profile.counts.owned })}</span>
          </Link>
          <Link href={`/${lang}/library/saved`} className={link}>
            <Heart aria-hidden size={16} />
            <span className="flex-1">{t(lang, "navSaved")}</span>
            <span className="text-xs text-ink-2 tabular-nums">{tf(lang, "savedCount", { n: profile.counts.saved })}</span>
          </Link>
          <Link href={`/${lang}/account`} className={link}>
            <UserRound aria-hidden size={16} />
            <span className="flex-1">{t(lang, "accountTitle")}</span>
          </Link>
        </nav>
      </aside>
    </div>
  );
}
