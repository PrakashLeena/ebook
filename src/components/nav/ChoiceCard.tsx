import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { LevelPicture } from "@/components/ui/LevelPicture";
import type { Level } from "@/shared/i18n/locales";

export type Tint = "al" | "ol" | "grade";

const TINT_BG: Record<Tint, string> = { al: "bg-al-tint", ol: "bg-ol-tint", grade: "bg-grade-tint" };
const TINT_TEXT: Record<Tint, string> = { al: "text-al", ol: "text-ol", grade: "text-grade" };

/** Shared card behaviour (docs/09 §A1): white card, lift on hover, press scale, staggered entrance. */
const CARD = "card card-lift card-press enter";
const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Keep "(…)" together: "க.பொ.த (உயர் தரம்)" wraps as "க.பொ.த / (உயர் தரம்)", not
 * "க.பொ.த (உயர் / தரம்)". An inline-block moves to the next line as a unit and only wraps inside
 * itself when it is wider than the whole line (never overflows the card).
 */
function keepGroupsTogether(text: string): ReactNode {
  const parts = text.split(/(\([^)]*\))/).filter(Boolean);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    part.startsWith("(") ? (
      <span key={i} className="inline-block">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

type Base = { href: string; title: string; subtitle?: ReactNode; index: number; className?: string };

/** A/L · O/L · Grades: decorative photo on top + localized HTML title (the real heading) below. */
export function LevelCard({
  href,
  title,
  subtitle,
  index,
  level,
  icon,
  landing = false,
}: Base & { level: Level; icon: ReactNode; landing?: boolean }) {
  return (
    <Link href={href} className={`${CARD} enter-slide level-card${landing ? " landing-card" : ""}`} style={stagger(index)}>
      <span aria-hidden className="level-card__media">
        <LevelPicture level={level} priority={index === 0} />
      </span>
      <span className="flex min-w-0 flex-1 shrink-0 flex-col justify-center gap-0.5 px-3.5 py-2.5 sm:flex-1 sm:justify-start sm:gap-1.5 sm:p-5">
        <span className="flex items-center gap-2.5">
          <span aria-hidden className={`level-card__icon grid size-7 shrink-0 place-items-center rounded-lg sm:size-8 ${TINT_BG[level]} ${TINT_TEXT[level]}`}>
            {icon}
          </span>
          <span className="min-w-0 flex-1 text-lg leading-tight font-bold text-balance sm:text-[21px]">
            {keepGroupsTogether(title)}
          </span>
          <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-2 sm:hidden" />
        </span>
        {subtitle ? <span className="text-[13px] leading-snug text-ink-2 sm:text-sm">{subtitle}</span> : null}
        <span aria-hidden className="mt-auto hidden items-center justify-end pt-2 text-ink-2 sm:flex">
          <ArrowRight size={20} />
        </span>
      </span>
    </Link>
  );
}

export type MediumAccent = "maroon" | "navy" | "gold";

/**
 * Home medium card (docs/11 §6): native name (26–30px) + "Tamil Medium" subtitle + arrow chip,
 * with a 4px coloured left accent that widens on hover. No glyph circle, zero image bytes.
 */
export function MediumCard({
  href,
  title,
  subtitle,
  index,
  accent,
  lang,
}: Base & { accent: MediumAccent; lang: string }) {
  return (
    <Link
      href={href}
      lang={lang}
      style={stagger(index)}
      className={`card card-press enter medium-card medium-card--${accent} flex min-h-[84px] items-center gap-4 py-3 pr-4 pl-6 sm:min-h-[200px] sm:flex-col sm:items-stretch sm:justify-between sm:p-6 sm:pl-8`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
        <span className="text-[26px] leading-tight font-semibold sm:text-[30px]">{title}</span>
        {subtitle ? <span className="text-sm text-ink-2">{subtitle}</span> : null}
      </span>
      <span aria-hidden className="medium-card__arrow grid size-10 shrink-0 place-items-center rounded-full sm:self-end">
        <ArrowRight size={20} />
      </span>
    </Link>
  );
}

/** A/L stream: compact row on phones (48px icon tile + name + subject preview), medium card on ≥ sm. */
export function StreamCard({ href, title, subtitle, index, icon }: Base & { icon: ReactNode }) {
  return (
    <Link
      href={href}
      style={stagger(index)}
      className={`${CARD} flex min-h-16 min-w-0 items-center gap-3 px-3 py-2.5 sm:min-h-[150px] sm:flex-col sm:items-start sm:gap-2 sm:p-5`}
    >
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-al-tint text-ink">
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] leading-tight font-bold text-balance wrap-anywhere min-[360px]:text-[17px] sm:text-[19px]">{title}</span>
        {subtitle ? <span className="line-clamp-1 text-[13px] leading-snug text-ink-2 sm:line-clamp-2">{subtitle}</span> : null}
      </span>
      <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-2 sm:hidden" />
    </Link>
  );
}

/** Grade tile: big numeral + "Grade" label, square-ish (max 160px). */
export function GradeTile({ href, title, subtitle, index }: Omit<Base, "title"> & { title: string | number }) {
  return (
    <Link
      href={href}
      style={stagger(index)}
      className={`${CARD} flex flex-col items-center justify-center gap-1 px-3 py-2 text-center`}
    >
      <span className="text-[44px] leading-none font-extrabold text-grade sm:text-[52px]">{title}</span>
      {subtitle ? <span className="text-[13px] font-semibold text-ink-2">{subtitle}</span> : null}
    </Link>
  );
}
