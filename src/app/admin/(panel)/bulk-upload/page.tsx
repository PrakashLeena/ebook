import { BulkUpload } from "@/components/admin/BulkUpload";
import { PageTitle } from "@/components/admin/ui";
import { getLabelDictionaryData } from "@/lib/admin/labelDictionary";
import { loadAdminCatalog } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";

/** /admin/bulk-upload — many PDFs with shared metadata and a per-row year/part table. */
export default async function AdminBulkUpload() {
  await requireAdminPage();
  const [catalog, dict] = await Promise.all([loadAdminCatalog(), getLabelDictionaryData()]);
  return (
    <div>
      <PageTitle title="Bulk upload" />
      <BulkUpload catalog={catalog} dict={dict} />
    </div>
  );
}
