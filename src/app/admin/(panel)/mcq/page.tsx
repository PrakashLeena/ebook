import Link from "next/link";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { buttonClass, Card, PageTitle, secondaryButtonClass, StatusBadge, TableWrap } from "@/components/admin/ui";
import { listMcqSets } from "@/lib/admin/mcq";
import { requireAdminPage } from "@/lib/auth/session";
import { practiceUrl } from "@/shared/mcq";

/** /admin/mcq — MCQ Practice sets (docs/18 S5). */
export default async function AdminMcqPage() {
  await requireAdminPage("/admin/mcq");
  const sets = await listMcqSets();
  return (
    <div>
      <PageTitle title="MCQ Practice">
        <Link href="/admin/mcq/new" className={buttonClass}>
          Upload a set
        </Link>
      </PageTitle>
      <Card>
        {sets.length === 0 ? (
          <p className="text-sm text-ink-2">No sets yet. Upload the standardized MCQ HTML or a JSON file and link it to its past paper.</p>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th>Set</th>
                <th>Medium</th>
                <th>Questions</th>
                <th>Time</th>
                <th>Attempts</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sets.map((s) => (
                <tr key={s.id}>
                  <td className="font-semibold">
                    {s.status === "published" ? (
                      <a href={practiceUrl(s.medium, s.slug)} target="_blank" rel="noreferrer" className="hover:underline">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                  </td>
                  <td>{s.medium}</td>
                  <td>{s.questions}</td>
                  <td>{Math.round(s.durationSec / 60)} min</td>
                  <td>{s.attempts}</td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      {s.origin === "elaboration" ? (
                        <Link href={`/admin/elaborations/${s.paperId}`} className={secondaryButtonClass}>
                          From elaboration
                        </Link>
                      ) : (
                        <Link href={`/admin/mcq/new?paper=${s.paperId}`} className={secondaryButtonClass}>
                          Re-upload HTML
                        </Link>
                      )}
                      <ConfirmButton
                        label={s.status === "published" ? "Unpublish" : "Publish"}
                        url={`/api/admin/mcq/${s.id}`}
                        body={{ status: s.status === "published" ? "draft" : "published" }}
                      />
                      <ConfirmButton
                        label="Delete"
                        method="DELETE"
                        url={`/api/admin/mcq/${s.id}`}
                        confirm={`Delete "${s.title}" permanently? Its images and ${s.attempts} saved attempt(s) are removed too. This cannot be undone.`}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}
