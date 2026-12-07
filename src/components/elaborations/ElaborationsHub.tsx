import "server-only";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/resources/EmptyState";
import type { Catalog, CatalogSubject } from "@/lib/db/queries/catalog";
import type { HubItem } from "@/lib/db/queries/resources";
import type { ElabAccess } from "@/lib/elaborations/access";
import { type ElabType, elabTypeOf, sectionPath } from "@/lib/elaborations/section";
import { GRADE_LABEL, LEVEL_SHORT, MEDIUM_LABEL } from "@/shared/i18n/dictionary";
import { type Lang, type Level, LEVELS } from "@/shared/i18n/locales";
import { t, tf } from "@/shared/i18n/ui";

import { type ElabCardStrings, ElaborationCard } from "./ElaborationCard";
import { toElabCard } from "./ElaborationsSection";
import { ElabTypeSwitch } from "./ElabTypeSwitch";

type Props = { lang: Lang; catalog: Catalog; items: HubItem[]; access: ElabAccess; type: ElabType };

type Group = { key: string; level: Level; subject: CatalogSubject; grade?: number; items: HubItem[] };

/** The subject's own Elaborations section (where year chips and Recommended live). */
function subjectSectionHref(lang: Lang, g: Group): string | undefined {
  const s = g.subject;
  if (g.level === "ol") return `/${lang}/ol/${s.slug}/elaborations`;
  if (g.level === "al") {
    const stream = s.primaryStream ?? s.streams[0];
    return stream ? `/${lang}/al/${stream}/${s.slug}/elaborations` : undefined;
  }
  return g.grade != null ? `/${lang}/grade/${g.grade}/${s.slug}/elaborations` : undefined;
}

/** level → subject (catalog order; grade subjects per grade) → items newest first. */
function groupItems(catalog: Catalog, items: HubItem[]): Group[] {
  const subjects = new Map(catalog.subjects.map((s) => [s.id, s]));
  const groups = new Map<string, Group>();
  for (const it of items) {
    const subject = subjects.get(it.subjectId);
    if (!subject) continue;
    const grade = it.level === "grade" ? it.grade : undefined;
    const key = `${it.level}:${subject.id}:${grade ?? ""}`;
    const g = groups.get(key) ?? { key, level: it.level, subject, grade, items: [] };
    g.items.push(it);
    groups.set(key, g);
  }
  return [...groups.values()].sort(
    (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (a.grade ?? 0) - (b.grade ?? 0) || a.subject.order - b.subject.order,
  );
}

/**
 * "/[lang]/elaborations" (docs/16 N2): every published elaboration in this medium, grouped by
 * level → subject, newest first. Notes | Video switch client-side like a subject's section.
 */
export function ElaborationsHub({ lang, catalog, items, access, type }: Props) {
  const singular = catalog.categories.find((c) => c.slug === "elaborations")?.singular[lang] ?? t(lang, "sectionElaborations");
  const strings: ElabCardStrings = {
    free: t(lang, "free"),
    owned: t(lang, "owned"),
    open: t(lang, "elabOpen"),
    buy: t(lang, "buy"),
    preview: t(lang, "elabPreview"),
    locked: t(lang, "elabLocked"),
    save: t(lang, "saveItem"),
    saved: t(lang, "savedState"),
    buyToSave: t(lang, "buyToSave"),
  };
  const base = `/${lang}/elaborations`;

  const panel = (kind: ElabType) => {
    const groups = groupItems(
      catalog,
      items.filter((r) => elabTypeOf(r.format) === kind),
    );
    if (groups.length === 0) return <EmptyState message={t(lang, kind === "video" ? "elabVideoEmpty" : "elabNotesEmpty")} />;
    let lastLevel: Level | undefined;
    return groups.map((g) => {
      const levelHeading = g.level !== lastLevel ? LEVEL_SHORT[g.level][lang] : undefined;
      lastLevel = g.level;
      const name = g.subject.names[lang];
      const heading = g.grade != null ? `${name} · ${GRADE_LABEL(g.grade)[lang]}` : name;
      const more = subjectSectionHref(lang, g);
      const id = `hub-${kind}-${g.key.replace(/[^a-z0-9]/gi, "-")}`;
      return (
        <section key={g.key} aria-labelledby={id} className="mb-4">
          {levelHeading ? <h2 className="mt-1 mb-2 text-xs font-bold tracking-wide text-ink-2 uppercase">{levelHeading}</h2> : null}
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h3 id={id} className="text-base font-bold">
              {heading}
            </h3>
            {more ? (
              <Link href={sectionPath(more, { type: kind })} prefetch={false} className="flex min-h-9 items-center gap-0.5 text-sm font-semibold text-ink-2 hover:text-ink">
                {t(lang, "searchSeeAll")}
                <ChevronRight aria-hidden size={16} />
              </Link>
            ) : null}
          </div>
          <ul className="card-grid">
            {g.items.map((r) => (
              <ElaborationCard key={r.id} view={toElabCard(r, lang, name, singular, access)} lang={lang} strings={strings} />
            ))}
          </ul>
        </section>
      );
    });
  };

  return (
    <article className="elab-section">
      <h1 className="mb-1 text-[22px] leading-snug font-extrabold">{t(lang, "sectionElaborations")}</h1>
      <p className="mb-2.5 text-sm text-ink-2">{t(lang, "elabHubIntro")}</p>
      <ElabTypeSwitch
        initial={type}
        labels={{ notes: t(lang, "elabHubBooks"), video: t(lang, "elabHubVideos"), nav: t(lang, "elabTypes") }}
        hrefs={{ notes: sectionPath(base, { type: "notes" }), video: sectionPath(base, { type: "video" }) }}
        aside={
          <p className="text-xs text-ink-2">
            {MEDIUM_LABEL[lang][lang]} · {tf(lang, "elabCount", { n: items.length })}
          </p>
        }
        notes={panel("notes")}
        video={panel("video")}
      />
    </article>
  );
}
