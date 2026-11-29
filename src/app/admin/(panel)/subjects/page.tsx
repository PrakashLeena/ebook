import { CatalogPage } from "@/components/admin/CatalogPage";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/subjects — list + create/edit (?edit=<id> or ?edit=new). */
export default async function AdminSubjects({ searchParams }: PageProps<"/admin/subjects">) {
  await requireAdminPage();
  const edit = (await searchParams).edit;
  const catalog = await loadAdminCatalog();
  return <CatalogPage entity="subjects" catalog={catalog} edit={typeof edit === "string" ? edit : undefined} />;
}
