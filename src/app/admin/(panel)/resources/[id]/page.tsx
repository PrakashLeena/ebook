import { Types } from "mongoose";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { ResourceForm } from "@/components/admin/ResourceForm";
import { Card, formatDateTime, formatLkr, PageTitle, StatusBadge } from "@/components/admin/ui";
import { getLabelDictionaryData } from "@/lib/admin/labelDictionary";
import { daysAgo, loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { publicEnv } from "@/lib/env";
import type { Term } from "@/shared/i18n/locales";
import { publicObjectUrl } from "@/lib/r2/keys";
import { objectId } from "@/lib/validation/common";

/** /admin/resources/[id] — edit metadata, replace file, toggle paid, status, downloads. */
export default async function AdminEditResource({ params, searchParams }: PageProps<"/admin/resources/[id]">) {
  await requireAdminPage();
  const id = objectId.safeParse((await params).id);
  if (!id.success) notFound();
  const created = (await searchParams).created === "1";

  await connectDb();
  const doc = await Resource.findById(new Types.ObjectId(id.data)).lean();
  if (!doc) notFound();
  if (doc.format === "html-notes" || doc.format === "html-video") redirect(`/admin/elaborations/${id.data}`);
  const [catalog, dict, last30] = await Promise.all([
    loadAdminCatalog(),
    getLabelDictionaryData(),
    DownloadEvent.countDocuments({ resourceId: doc._id, at: trusted({ $gte: daysAgo(30) }) }),
  ]);
  const subject = catalog.subjects.find((s) => s.id === String(doc.subjectId));
  const category = catalog.categories.find((c) => c.id === String(doc.categoryId));
  const url = `/api/admin/resources/${id.data}`;
  const publicPath =
    subject && category
      ? subject.level === "al"
        ? `/${doc.medium}/al/${subject.primaryStream ?? subject.streams[0]}/${subject.slug}`
        : subject.level === "ol"
          ? `/${doc.medium}/ol/${subject.slug}`
          : `/${doc.medium}/grade/${doc.grade}/${subject.slug}`
      : null;
  const base = publicEnv.NEXT_PUBLIC_R2_PUBLIC_BASE_URL;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={doc.title.en ?? doc.slug}>
        <StatusBadge status={doc.status} />
      </PageTitle>
      {created ? <p className="rounded-lg bg-free-tint p-2 text-sm text-free">Saved. The public pages were refreshed.</p> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Status">
          <div className="flex flex-wrap gap-2">
            {doc.status !== "published" ? <ConfirmButton label="Publish" url={url} body={{ status: "published" }} /> : null}
            {doc.status === "published" ? <ConfirmButton label="Unpublish" url={url} body={{ status: "draft" }} /> : null}
            {doc.status !== "archived" ? (
              <ConfirmButton label="Archive" confirm="Archive this resource? It disappears from the site." url={url} body={{ status: "archived" }} />
            ) : null}
          </div>
        </Card>
        <Card title="File">
          <p className="text-sm">
            {doc.isPaid ? "Paid" : "Free"} · {doc.bucket} bucket · {doc.pages ? `${doc.pages} pages · ` : ""}
            {(doc.sizeBytes / 1024).toFixed(0)} KB
          </p>
          <p className="mt-1 text-xs break-all text-ink-2">{doc.r2Key}</p>
          {!doc.isPaid && doc.bucket === "public" && base ? (
            <a className="mt-1 block text-xs underline" href={publicObjectUrl(base, doc.r2Key)} target="_blank" rel="noreferrer">
              Open public file
            </a>
          ) : null}
          {doc.isPaid ? <p className="mt-1 text-sm">Price: {formatLkr(doc.priceCents)}</p> : null}
        </Card>
        <Card title="Downloads">
          <p className="text-sm">
            Total {doc.downloadCount} · last 30 days {last30}
          </p>
          <p className="mt-1 text-xs text-ink-2">Updated {formatDateTime(doc.updatedAt)}</p>
          {publicPath && doc.status === "published" ? (
            <Link className="mt-1 block text-xs underline" href={publicPath} target="_blank">
              View on site
            </Link>
          ) : null}
        </Card>
      </div>

      <ResourceForm
        catalog={catalog}
        dict={dict}
        initial={{
          id: id.data,
          status: doc.status,
          fileName: doc.fileName,
          sizeBytes: doc.sizeBytes,
          sha256: doc.sha256,
          medium: doc.medium,
          level: doc.level,
          subjectId: String(doc.subjectId),
          categoryId: String(doc.categoryId),
          sourceId: doc.sourceId ? String(doc.sourceId) : undefined,
          year: doc.year ?? undefined,
          grade: doc.grade ?? undefined,
          term: (doc.term ?? undefined) as Term | undefined,
          part: doc.part,
          syllabus: doc.syllabus ?? undefined,
          isPaid: doc.isPaid,
          priceCents: doc.priceCents ?? undefined,
          watermark: doc.watermark,
          maxDownloadsPerPurchase: doc.maxDownloadsPerPurchase,
          customTitle: doc.customTitle?.en && doc.customTitle.si && doc.customTitle.ta ? { en: doc.customTitle.en, si: doc.customTitle.si, ta: doc.customTitle.ta } : undefined,
        }}
      />
    </div>
  );
}
