import Link from "next/link";

import type { AdminCatalog } from "@/lib/admin/queries";
import { STREAM } from "@/shared/i18n/dictionary";
import type { CatalogEntity } from "@/lib/validation/admin.schema";

import { emptyEntity } from "./catalogDefaults";
import { CatalogEditor } from "./CatalogEditor";
import { buttonClass, formatLkr, PageTitle, TableWrap } from "./ui";

const TITLES: Record<CatalogEntity, string> = {
  subjects: "Subjects",
  categories: "Categories (tabs)",
  sources: "Sources",
  presets: "Package presets",
};

/** Shared list + editor for subjects / categories / sources / presets (?edit=<id> or ?edit=new). */
export function CatalogPage({ entity, catalog, edit }: { entity: CatalogEntity; catalog: AdminCatalog; edit?: string }) {
  const items = catalog[entity] as { id: string; slug: string; active: boolean }[];
  const editing = edit === "new" ? undefined : items.find((i) => i.id === edit);
  const subjectName = new Map(catalog.subjects.map((s) => [s.id, s.names.en]));
  const editingValues = Object.fromEntries(Object.entries(editing ?? {}).filter(([k]) => k !== "id"));

  return (
    <div>
      <PageTitle title={TITLES[entity]}>
        <Link className={buttonClass} href={`/admin/${entity}?edit=new`}>
          New
        </Link>
      </PageTitle>

      {edit ? (
        <CatalogEditor
          key={edit}
          entity={entity}
          id={editing?.id}
          initial={editing ? editingValues : emptyEntity(entity)}
          catalog={catalog}
        />
      ) : null}

      <TableWrap>
        <thead>
          <tr>
            <th>Slug</th>
            <th>English</th>
            <th>Details</th>
            <th>Active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {entity === "subjects"
            ? catalog.subjects.map((s) => (
                <tr key={s.id}>
                  <td>{s.slug}</td>
                  <td>{s.names.en}</td>
                  <td className="text-xs">
                    {s.level.toUpperCase()}
                    {s.streams.length ? ` · ${s.streams.map((x) => (x === s.primaryStream ? `${STREAM[x].en}*` : STREAM[x].en)).join(", ")}` : ""}
                    {s.grades.length ? ` · grades ${s.grades.join(",")}` : ""} · {s.mediums.join("/")}
                  </td>
                  <td>{s.active ? "yes" : "no"}</td>
                  <td>
                    <Link className="underline" href={`/admin/subjects?edit=${s.id}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))
            : null}
          {entity === "categories"
            ? catalog.categories.map((c) => (
                <tr key={c.id}>
                  <td>{c.slug}</td>
                  <td>{c.names.en}</td>
                  <td className="text-xs">
                    {c.levels.join(", ")}
                    {c.isDefault ? " · default" : ""}
                    {c.supportsYearRange ? " · year range" : ""}
                    {c.defaultPaid ? ` · paid ${formatLkr(c.defaultPriceCents)}` : ""}
                    {c.subjectIds.length ? ` · only ${c.subjectIds.map((id) => subjectName.get(id)).join(", ")}` : ""}
                  </td>
                  <td>{c.active ? "yes" : "no"}</td>
                  <td>
                    <Link className="underline" href={`/admin/categories?edit=${c.id}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))
            : null}
          {entity === "sources"
            ? catalog.sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.slug}</td>
                  <td>{s.names.en}</td>
                  <td className="text-xs">
                    {s.type}
                    {s.showAsGradeChip ? " · grade chip" : ""}
                  </td>
                  <td>{s.active ? "yes" : "no"}</td>
                  <td>
                    <Link className="underline" href={`/admin/sources?edit=${s.id}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))
            : null}
          {entity === "presets"
            ? catalog.presets.map((p) => (
                <tr key={p.id}>
                  <td>{p.slug}</td>
                  <td>{p.names.en}</td>
                  <td className="text-xs">
                    {p.level.toUpperCase()}
                    {p.stream ? ` · ${STREAM[p.stream].en}` : ""} · {p.subjectIds.map((id) => subjectName.get(id)).join(", ")}
                  </td>
                  <td>{p.active ? "yes" : "no"}</td>
                  <td>
                    <Link className="underline" href={`/admin/presets?edit=${p.id}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              ))
            : null}
        </tbody>
      </TableWrap>
    </div>
  );
}
