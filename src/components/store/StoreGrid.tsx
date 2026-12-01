"use client";

import { BookOpenText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Badge } from "@/components/ui/Badge";
import type { Lang } from "@/shared/i18n/locales";
import { resourceUrl } from "@/shared/urls";

export type StoreCard = {
  id: string;
  slug: string;
  level: string;
  subjectId: string;
  subjectName: string;
  title: string;
  price: string;
  meta: string;
  cover?: string;
};

type GridProps = {
  lang: string;
  items: StoreCard[];
  levels: { key: string; label: string }[];
  strings: { all: string; subject: string; empty: string };
};

/** Store grid with level chips + subject select (client filter, state in the URL). */
export function StoreGrid(props: GridProps) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const set = (k: string, v: string) => {
    const sp = new URLSearchParams(params.toString());
    if (v) sp.set(k, v);
    else sp.delete(k);
    if (k === "level") sp.delete("subject");
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return <StoreGridView {...props} level={params.get("level") ?? ""} subject={params.get("subject") ?? ""} onSet={set} />;
}

/** Hook-free render of the grid — also the static (prerendered) Suspense fallback with no filter applied. */
export function StoreGridView({
  lang,
  items,
  levels,
  strings,
  level = "",
  subject = "",
  onSet,
}: GridProps & { level?: string; subject?: string; onSet?: (k: string, v: string) => void }) {
  const set = (k: string, v: string) => onSet?.(k, v);
  const byLevel = items.filter((i) => !level || i.level === level);
  const subjects = [...new Map(byLevel.map((i) => [i.subjectId, i.subjectName])).entries()];
  const shown = byLevel.filter((i) => !subject || i.subjectId === subject);

  const chip = (key: string, label: string) => (
    <button
      key={key || "all"}
      type="button"
      aria-pressed={level === key}
      onClick={() => set("level", key)}
      className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-150 ${level === key ? "btn-primary border-ink" : "border-line bg-card text-ink-2 hover:text-ink"}`}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {chip("", strings.all)}
        {levels.map((l) => chip(l.key, l.label))}
        {subjects.length > 1 ? (
          <label className="flex items-center gap-1.5 text-sm">
            <span className="sr-only">{strings.subject}</span>
            <select
              value={subject}
              onChange={(e) => set("subject", e.target.value)}
              className="min-h-11 rounded-lg border border-line bg-card px-2 text-sm font-semibold"
            >
              <option value="">{strings.subject}</option>
              {subjects.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-card px-4 py-8 text-center text-ink-2">{strings.empty}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shown.map((i, n) => (
            <li key={i.id}>
              <Link
                href={resourceUrl({ slug: i.slug, medium: lang as Lang, isPaid: true })}
                style={{ "--i": Math.min(n, 8) } as CSSProperties}
                className="card card-lift card-press enter flex h-full flex-col overflow-hidden rounded-xl"
              >
                <div className="relative aspect-[3/4] bg-al-tint">
                  {i.cover ? (
                    <Image src={i.cover} alt="" fill sizes="(min-width: 640px) 200px, 45vw" className="object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-ink-2">
                      <BookOpenText aria-hidden size={36} />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-2.5">
                  <p className="text-sm leading-snug font-semibold">{i.title}</p>
                  <p className="text-xs text-ink-2">{i.meta}</p>
                  <span className="mt-auto pt-1">
                    <Badge kind="paid">{i.price}</Badge>
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
