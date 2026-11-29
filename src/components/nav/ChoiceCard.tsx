import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export type Tint = "al" | "ol" | "grade";

const TINT: Record<Tint, { border: string; icon: string }> = {
  al: { border: "border-l-al", icon: "bg-al-tint" },
  ol: { border: "border-l-ol", icon: "bg-ol-tint" },
  grade: { border: "border-l-grade", icon: "bg-grade-tint" },
};

type ChoiceCardProps = {
  href: string;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  tint?: Tint;
  /** "big" = home medium cards, "numeral" = grade cards, "stream" = smaller 18px title */
  variant?: "default" | "big" | "numeral" | "stream";
  className?: string;
  lang?: string;
};

/**
 * Never break inside "(…)": "க.பொ.த (உயர் தரம்)" wraps as "க.பொ.த / (உயர் தரம்)",
 * not "க.பொ.த (உயர் / தரம்)".
 */
function keepGroupsTogether(text: string): ReactNode {
  const parts = text.split(/(\([^)]*\))/).filter(Boolean);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    part.startsWith("(") ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** Big always-visible navigation card with the 4px level-tint left border (the brand). */
export function ChoiceCard({ href, title, subtitle, icon, tint = "al", variant = "default", className = "", lang }: ChoiceCardProps) {
  const t = TINT[tint];

  if (variant === "numeral") {
    return (
      <Link
        href={href}
        lang={lang}
        className={`flex min-h-[72px] flex-col items-center justify-center rounded-card border border-l-4 border-line bg-card px-4 py-2 text-center transition-transform duration-150 active:scale-[0.98] ${t.border} ${className}`}
      >
        <span className="text-[44px] leading-none font-extrabold">{title}</span>
        {subtitle ? <span className="mt-1 text-[13px] text-ink-2">{subtitle}</span> : null}
      </Link>
    );
  }

  const titleSize = variant === "big" ? "text-[30px]" : variant === "stream" ? "text-lg" : "text-[21px]";
  // Stream previews may be cut (ellipsis allowed there); hints elsewhere always wrap fully.
  const subtitleClass = variant === "stream" ? "line-clamp-2" : "";

  return (
    <Link
      href={href}
      lang={lang}
      className={`flex min-h-[72px] min-w-0 items-center gap-3.5 rounded-card border border-l-4 border-line bg-card px-4 py-2 transition-transform duration-150 active:scale-[0.98] ${t.border} ${className}`}
    >
      {icon ? (
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-xl text-[22px] text-ink ${t.icon}`}>
          {icon}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`${titleSize} leading-tight font-bold text-balance`}>
          {typeof title === "string" ? keepGroupsTogether(title) : title}
        </span>
        {subtitle ? <span className={`text-[13px] leading-snug text-ink-2 ${subtitleClass}`}>{subtitle}</span> : null}
      </span>
      <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-2" />
    </Link>
  );
}
