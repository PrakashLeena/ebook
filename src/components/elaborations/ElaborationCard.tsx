import { NotebookPen, PlayCircle } from "lucide-react";
import Link from "next/link";

import { PaperCover } from "@/components/resources/PaperCover";
import { Badge } from "@/components/ui/Badge";
import type { Lang } from "@/shared/i18n/locales";

export type ElabCardView = {
  id: string;
  href: string;
  label: string;
  type: "notes" | "video";
  /** "50 MCQs" / "18 min" / "12 pages" */
  badge?: string;
  isPaid: boolean;
  price?: string;
  year?: number;
  cover: { subject: string; year?: number; type: string; medium: string };
};

/** One elaboration on the subject's Elaborations section: text cover with a Notes / Video badge. */
export function ElaborationCard({ view, lang, freeLabel }: { view: ElabCardView; lang: Lang; freeLabel: string }) {
  const Icon = view.type === "video" ? PlayCircle : NotebookPen;
  return (
    <li className="card paper-card elab-card flex min-w-0 flex-col overflow-hidden rounded-xl" data-elab-type={view.type}>
      <Link href={view.href} prefetch={false} title={view.label} className="paper-cover-link relative block">
        <PaperCover {...view.cover} lang={lang} variant="answer" />
        <span className="elab-card__badge">
          <Icon aria-hidden size={13} />
          {view.badge ? <span>{view.badge}</span> : null}
        </span>
        <span className="sr-only">{view.label}</span>
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-2">
        <Link href={view.href} prefetch={false} title={view.label} className="line-clamp-2 text-xs leading-snug font-semibold wrap-anywhere hover:underline">
          {view.label}
        </Link>
        <div className="mt-auto flex items-center justify-between gap-1 pt-1">
          {view.isPaid ? <Badge kind="paid">{view.price}</Badge> : <Badge kind="free">{freeLabel}</Badge>}
        </div>
      </div>
    </li>
  );
}
