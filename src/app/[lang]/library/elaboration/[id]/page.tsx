import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Types } from "mongoose";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { WithProfileAside } from "@/components/account/ProfileAside";
import { SaveButton } from "@/components/account/SaveButton";
import { ElaborationViewer } from "@/components/elaborations/ElaborationViewer";
import { PageShell, samePathAllLangs } from "@/components/nav/PageShell";
import { type AppUser, requireStudentPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { ReadingProgress, Resource } from "@/lib/db/models";
import { compareResources, getCatalog, getSubjectResources } from "@/lib/db/queries";
import { elaborationsCategory } from "@/lib/elaborations/section";
import { openableIds } from "@/lib/library/owned";
import { profileView } from "@/lib/library/profile";
import { savedIdSet } from "@/lib/library/saved";
import { objectId } from "@/lib/validation/common";
import { t } from "@/shared/i18n/ui";
import { elaborationViewerUrl as viewerPath, resourceUrl, subjectUrl } from "@/shared/urls";

import { langParam } from "../../../params";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/library/elaboration/[id]">): Promise<Metadata> {
  const lang = langParam((await params).lang);
  return { title: t(lang, "sectionElaborations"), robots: { index: false, follow: false } };
}

/**
 * "/[lang]/library/elaboration/[id]" — noindex viewer (docs/13 B4, docs/14 R5.2). PDF elaborations
 * use the page-image reader (/library/[id]); HTML notes / videos open in the sandboxed frame.
 * Not accessible (paid, not owned) → the teaser, where Buy is.
 */
export default async function ElaborationViewerPage({ params }: PageProps<"/[lang]/library/elaboration/[id]">) {
  const p = await params;
  const lang = langParam(p.lang);
  const id = objectId.safeParse(p.id);
  if (!id.success) notFound();
  const session = await requireStudentPage(lang, viewerPath(lang, id.data));
  const user = session.user as AppUser;

  await connectDb();
  const [catalog, r] = await Promise.all([
    getCatalog(),
    Resource.findOne(
      { _id: new Types.ObjectId(id.data), status: "published" },
      { slug: 1, subjectId: 1, medium: 1, title: 1, customTitle: 1, format: 1, isPaid: 1, relatedPaperIds: 1, categoryId: 1, grade: 1, mobileKey: 1 },
    ).lean(),
  ]);
  const elab = elaborationsCategory(catalog);
  if (!r || !elab || String(r.categoryId) !== elab.id) notFound();
  const teaser = resourceUrl({ slug: r.slug, medium: r.medium, isPaid: r.isPaid, elaboration: true });
  if (!(await openableIds(user.id, [id.data])).has(id.data)) redirect(teaser);
  if ((r.format ?? "pdf") === "pdf") redirect(`/${lang}/library/${id.data}`);

  const subject = catalog.subjects.find((s) => s.id === String(r.subjectId));
  if (!subject) notFound();
  const [all, saved, progress, profile] = await Promise.all([
    getSubjectResources(subject.id, r.medium),
    savedIdSet(user.id),
    ReadingProgress.findOne({ userId: user.id, resourceId: r._id }, { lastPositionSec: 1 }).lean(),
    profileView(user),
  ]);
  const siblings = all.filter((i) => i.categoryId === elab.id).sort(compareResources);
  const at = siblings.findIndex((i) => i.id === id.data);
  const prev = at > 0 ? siblings[at - 1] : undefined;
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : undefined;
  const paper = (r.relatedPaperIds ?? []).map(String).map((pid) => all.find((i) => i.id === pid && !i.isPaid)).find(Boolean);
  const title = r.customTitle?.[lang] || r.title[lang] || r.title.en || "";
  const sectionHref = `${subjectUrl(lang, subject, { grade: r.grade ?? undefined })}/elaborations`;
  const navLink = "flex min-h-10 min-w-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-ink-2 hover:text-ink";

  return (
    <PageShell lang={lang} wide langPaths={samePathAllLangs(`/library/elaboration/${id.data}`)} crumbs={[]}>
      <WithProfileAside lang={lang} profile={profile}>
        <ElaborationViewer
          id={id.data}
          lang={lang}
          title={title}
          backHref={sectionHref}
          frameSrc={`/api/elaborations/${id.data}/frame`}
          startSec={progress?.lastPositionSec ?? undefined}
          hasMobile={Boolean(r.mobileKey)}
          labels={{ back: t(lang, "back"), fullscreen: t(lang, "elabFullscreen") }}
          save={
            <SaveButton
              id={id.data}
              initialSaved={saved.has(id.data)}
              canSave
              labels={{ save: t(lang, "saveItem"), saved: t(lang, "savedState"), buyToSave: t(lang, "buyToSave") }}
            />
          }
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {prev ? (
            <Link href={viewerPath(lang, prev.id)} prefetch={false} className={navLink}>
              <ChevronLeft aria-hidden size={16} />
              <span className="truncate">{t(lang, "elabPrev")}</span>
            </Link>
          ) : (
            <span />
          )}
          {paper ? (
            <Link href={resourceUrl({ slug: paper.slug, medium: lang, isPaid: false })} prefetch={false} className={`${navLink} text-ink underline underline-offset-2`}>
              {t(lang, "elabRelatedPaper")}
            </Link>
          ) : null}
          {next ? (
            <Link href={viewerPath(lang, next.id)} prefetch={false} className={navLink}>
              <span className="truncate">{t(lang, "elabNext")}</span>
              <ChevronRight aria-hidden size={16} />
            </Link>
          ) : (
            <span />
          )}
        </div>
      </WithProfileAside>
    </PageShell>
  );
}
