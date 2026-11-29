import { CatalogPage } from "@/components/admin/CatalogPage";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/categories — list + create/edit (?edit=<id> or ?edit=new). */
export default async function AdminCategories({ searchParams }: PageProps<"/admin/categories">) {
  await requireAdminPage();
  const edit = (await searchParams).edit;
  const catalog = await loadAdminCatalog();
  return <CatalogPage entity="categories" catalog={catalog} edit={typeof edit === "string" ? edit : undefined} />;
}
