import { ResourceForm } from "@/components/admin/ResourceForm";
import { PageTitle } from "@/components/admin/ui";
import { getLabelDictionaryData } from "@/lib/admin/labelDictionary";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/resources/new — single upload with live trilingual label preview. */
export default async function AdminNewResource() {
  await requireAdminPage();
  const [catalog, dict] = await Promise.all([loadAdminCatalog(), getLabelDictionaryData()]);
  return (
    <div>
      <PageTitle title="Upload a resource" />
      <ResourceForm catalog={catalog} dict={dict} />
    </div>
  );
}
