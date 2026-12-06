import { Types } from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ElabPreview } from "@/components/admin/ElabPreview";
import { PageTitle, secondaryButtonClass, StatusBadge } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Resource } from "@/lib/db/models";
import { objectId } from "@/lib/validation/common";

/** /admin/elaborations/[id]/preview — the protected frame as students see it (drafts allowed for admins). */
export default async function AdminPreviewElaboration({ params }: PageProps<"/admin/elaborations/[id]/preview">) {
  await requireAdminPage();
  const id = objectId.safeParse((await params).id);
  if (!id.success) notFound();
  await connectDb();
  const doc = await Resource.findById(new Types.ObjectId(id.data), { title: 1, customTitle: 1, format: 1, status: 1, mobileKey: 1 }).lean();
  if (!doc || (doc.format !== "html-notes" && doc.format !== "html-video")) notFound();
  const title = doc.customTitle?.en || doc.title.en || "";
  return (
    <div>
      <PageTitle title={`Preview: ${title}`}>
        <StatusBadge status={doc.status} />
        <Link href={`/admin/elaborations/${id.data}`} className={secondaryButtonClass}>
          Edit
        </Link>
      </PageTitle>
      <ElabPreview id={id.data} title={title} hasMobile={Boolean(doc.mobileKey)} />
    </div>
  );
}
