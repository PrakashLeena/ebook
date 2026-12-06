import { Types } from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { ElaborationForm } from "@/components/admin/ElaborationForm";
import { PageTitle, secondaryButtonClass, StatusBadge } from "@/components/admin/ui";
import { DEFAULT_ELAB_PRICE_CENTS } from "@/lib/admin/elaborations";
import { getLabelDictionaryData } from "@/lib/admin/labelDictionary";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { objectId } from "@/lib/validation/common";
import { ELABORATIONS } from "@/shared/categories";
import type { Term } from "@/shared/i18n/locales";

const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** /admin/elaborations/[id] — edit, replace any file, paid/free, unpublish, delete (soft = archive). */
export default async function AdminEditElaboration({ params }: PageProps<"/admin/elaborations/[id]">) {
  await requireAdminPage();
  const id = objectId.safeParse((await params).id);
  if (!id.success) notFound();
  await connectDb();
  const [doc, catalog, dict] = await Promise.all([
    Resource.findById(new Types.ObjectId(id.data)).lean(),
    loadAdminCatalog(),
    getLabelDictionaryData(),
  ]);
  const cat = catalog.categories.find((c) => c.slug === ELABORATIONS);
  if (!doc || !cat || String(doc.categoryId) !== cat.id || (doc.format !== "html-notes" && doc.format !== "html-video")) notFound();
  const tab = doc.format === "html-video" ? "videos" : "books";
  const url = `/api/admin/elaborations/${id.data}`;
  const ct = doc.customTitle;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={ct?.en || doc.title.en || doc.slug}>
        <StatusBadge status={doc.status} />
        <Link href={`/admin/elaborations/${id.data}/preview`} className={secondaryButtonClass} prefetch={false}>
          Preview
        </Link>
        <Link href={`/admin/elaborations?tab=${tab}`} className={secondaryButtonClass}>
          Back
        </Link>
      </PageTitle>
      <div className="flex flex-wrap gap-2">
        {doc.status !== "published" ? <ConfirmButton label="Publish" url={url} body={{ status: "published" }} /> : null}
        {doc.status === "published" ? <ConfirmButton label="Unpublish" url={url} body={{ status: "draft" }} /> : null}
        {doc.status !== "archived" ? (
          <ConfirmButton label="Delete" confirm="Delete this elaboration? It disappears from the site (files are kept; restore by publishing it again)." url={url} body={{ status: "archived" }} />
        ) : null}
      </div>
      <ElaborationForm
        catalog={catalog}
        dict={dict}
        format={doc.format}
        defaultPriceCents={cat.defaultPriceCents ?? DEFAULT_ELAB_PRICE_CENTS}
        initial={{
          id: id.data,
          format: doc.format,
          medium: doc.medium,
          level: doc.level,
          subjectId: String(doc.subjectId),
          year: doc.year ?? undefined,
          grade: doc.grade ?? undefined,
          term: (doc.term ?? undefined) as Term | undefined,
          relatedPaperId: doc.relatedPaperIds?.[0] ? String(doc.relatedPaperIds[0]) : undefined,
          isPaid: doc.isPaid,
          priceCents: doc.priceCents ?? undefined,
          customTitle: ct?.en && ct.si && ct.ta ? { en: ct.en, si: ct.si, ta: ct.ta } : undefined,
          questionCount: doc.questionCount ?? undefined,
          status: doc.status,
          files: {
            html: `index.html · ${formatMb(doc.sizeBytes)}`,
            mobile: doc.mobileKey ? `mobile.html${doc.mobileBytes ? ` · ${formatMb(doc.mobileBytes)}` : ""}` : undefined,
            audio: doc.audioKey ? `audio.${doc.audioKey.split(".").pop()} · ${formatMb(doc.audioBytes ?? 0)}` : undefined,
            durationSec: doc.durationSec ?? undefined,
          },
        }}
      />
    </div>
  );
}
