import Link from "next/link";

import { McqUploadForm } from "@/components/admin/McqUploadForm";
import { PageTitle, secondaryButtonClass } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/mcq/new — upload JSON or the standardized MCQ HTML → preview → save / publish. */
export default async function AdminNewMcqPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage("/admin/mcq/new");
  const paper = (await searchParams).paper;
  const initialPaperId = typeof paper === "string" && /^[a-f0-9]{24}$/.test(paper) ? paper : "";
  return (
    <div>
      <PageTitle title="Upload MCQ Practice">
        <Link href="/admin/mcq" className={secondaryButtonClass}>
          Back
        </Link>
      </PageTitle>
      <McqUploadForm initialPaperId={initialPaperId} />
    </div>
  );
}
