import { BookOpen, Lock, NotebookPen, PlayCircle, ShoppingCart } from "lucide-react";
import Link from "next/link";

import { SaveButton } from "@/components/account/SaveButton";
import { PaperCover } from "@/components/resources/PaperCover";
import { Badge } from "@/components/ui/Badge";
import type { Lang } from "@/shared/i18n/locales";

export type ElabCardView = {
  id: string;
  /** Public teaser (Preview). */
  href: string;
  /** Viewer, when the student can open it. */
  openHref: string;
  label: string;
  type: "notes" | "video";
  /** "50 MCQs" / "18 min" / "12 pages" */
  badge?: string;
  isPaid: boolean;
  price?: string;
  year?: number;
  canOpen: boolean;
  saved: boolean;
  /** Video watched so far, 0–1. */
  progress?: number;
  cover: { subject: string; year?: number; type: string; medium: string };
};

export type ElabCardStrings = {
  free: string;
  owned: string;
  open: string;
  buy: string;
  preview: string;
  locked: string;
  save: string;
  saved: string;
  buyToSave: string;
};

/**
 * One elaboration (docs/14 R5.2): compact cover with a Notes / Video badge, lock overlay when it
 * cannot be opened, "Owned" ribbon, video progress, Save heart; under it the Free / price chip and
 * one action (Open, or Buy). Hover / focus lifts the card and shows "Preview" (the teaser).
 */
export function ElaborationCard({ view, lang, strings }: { view: ElabCardView; lang: Lang; strings: ElabCardStrings }) {
  const Icon = view.type === "video" ? PlayCircle : NotebookPen;
  const main = view.canOpen ? view.openHref : view.href;
  const owned = view.isPaid && view.canOpen;
  return (
    <li className="card paper-card elab-card flex min-w-0 flex-col overflow-hidden rounded-xl" data-elab-type={view.type} data-locked={view.canOpen ? undefined : ""}>
      <div className="relative">
        <Link href={main} prefetch={false} title={view.label} className="paper-cover-link relative block">
          <PaperCover {...view.cover} lang={lang} variant="answer" />
          <span className="elab-card__badge">
            <Icon aria-hidden size={12} />
            {view.badge ? <span>{view.badge}</span> : null}
          </span>
          {owned ? <span className="elab-card__ribbon">{strings.owned}</span> : null}
          {view.canOpen ? null : (
            <span className="elab-card__lock" title={strings.locked}>
              <Lock aria-hidden size={18} />
            </span>
          )}
          {view.progress ? (
            <span aria-hidden className="elab-card__progress">
              <span style={{ width: `${Math.round(view.progress * 100)}%` }} />
            </span>
          ) : null}
          <span className="sr-only">{view.label}</span>
        </Link>
        <span className="elab-card__save">
          <SaveButton
            id={view.id}
            initialSaved={view.saved}
            canSave={view.canOpen}
            labels={{ save: strings.save, saved: strings.saved, buyToSave: strings.buyToSave }}
          />
        </span>
        <Link href={view.href} prefetch={false} className="elab-card__preview">
          {strings.preview}
        </Link>
      </div>
      <div className="flex items-center justify-between gap-1 pt-1.5">
        {view.isPaid ? <Badge kind="paid">{view.price}</Badge> : <Badge kind="free">{strings.free}</Badge>}
        {view.canOpen ? (
          <Link href={view.openHref} prefetch={false} aria-label={`${strings.open}: ${view.label}`} title={strings.open} className="elab-card__action btn-primary">
            <BookOpen aria-hidden size={15} />
          </Link>
        ) : (
          <a href={`/${lang}/checkout/${view.id}`} rel="nofollow" aria-label={`${strings.buy}: ${view.label}`} title={strings.buy} className="elab-card__action btn-primary bg-paid text-white hover:bg-paid">
            <ShoppingCart aria-hidden size={15} />
          </a>
        )}
      </div>
    </li>
  );
}
