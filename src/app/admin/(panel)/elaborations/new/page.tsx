import Link from "next/link";

import { ElaborationForm } from "@/components/admin/ElaborationForm";
import { PageTitle, secondaryButtonClass } from "@/components/admin/ui";
import { DEFAULT_ELAB_PRICE_CENTS } from "@/lib/admin/elaborations";
import { getLabelDictionaryData } from "@/lib/admin/labelDictionary";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { ELABORATIONS } from "@/shared/categories";

/** /admin/elaborations/new?tab=books|videos — one simple screen (docs/15 P1.2). */
export default async function AdminNewElaboration({ searchParams }: PageProps<"/admin/elaborations/new">) {
  await requireAdminPage();
  const video = (await searchParams).tab === "videos";
  const [catalog, dict] = await Promise.all([loadAdminCatalog(), getLabelDictionaryData()]);
  const price = catalog.categories.find((c) => c.slug === ELABORATIONS)?.defaultPriceCents ?? DEFAULT_ELAB_PRICE_CENTS;
  return (
    <div>
      <PageTitle title={video ? "New elaboration video" : "New elaboration book"}>
        <Link href={`/admin/elaborations?tab=${video ? "videos" : "books"}`} className={secondaryButtonClass}>
          Back
        </Link>
      </PageTitle>
      <ElaborationForm catalog={catalog} dict={dict} format={video ? "html-video" : "html-notes"} defaultPriceCents={price} />
    </div>
  );
}
