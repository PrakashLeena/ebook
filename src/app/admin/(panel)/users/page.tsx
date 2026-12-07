import { z } from "zod";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { buttonClass, filterBarClass, formatDateTime, inputClass, PageTitle, Pagination, StatusBadge, TableWrap } from "@/components/admin/ui";
import { listWindow, PAGE_SIZE } from "@/lib/admin/queries";
import { usersCollection } from "@/lib/admin/users";
import { requireAdminPage } from "@/lib/auth/session";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * /admin/users — admin accounts (public buyers have no accounts; see Orders). Only ADMIN_EMAILS can
 * ever sign in; demote / ban here removes access even before the env var is changed (audited).
 */
export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdminPage();
  const sp = await searchParams;
  const q = z.string().trim().max(100).optional().catch(undefined).parse(typeof sp.q === "string" ? sp.q : undefined);
  const { page, more, skip, limit } = listWindow(sp);

  const users = await usersCollection();
  // trusted-check-ignore: raw driver (Better Auth user collection), not sanitized
  const filter = q ? { email: { $regex: escapeRegex(q.toLowerCase()) } } : {};
  const [total, rows] = await Promise.all([
    users.countDocuments(filter),
    users
      .find(filter, { projection: { email: 1, name: 1, role: 1, banned: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
  ]);

  return (
    <div>
      <PageTitle title="Students" />
      <form className={`${filterBarClass} flex gap-2`} method="get">
        <input name="q" defaultValue={q} placeholder="Search email" className={inputClass} />
        <button className={buttonClass}>Search</button>
      </form>
      <TableWrap>
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Joined</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => {
            const id = String(u._id);
            const self = id === me.id;
            const url = `/api/admin/users/${id}`;
            return (
              <tr key={id}>
                <td>
                  {u.email}
                  {u.name ? <span className="block text-xs text-ink-2">{u.name}</span> : null}
                </td>
                <td className="whitespace-nowrap">
                  <StatusBadge status={u.role ?? "USER"} /> {u.banned ? <StatusBadge status="BANNED" /> : null}
                </td>
                <td className="text-xs whitespace-nowrap">{formatDateTime(u.createdAt)}</td>
                <td className="flex flex-wrap gap-1">
                  {self ? (
                    <span className="text-xs text-ink-2">(you)</span>
                  ) : (
                    <>
                      {u.role === "ADMIN" ? (
                        <ConfirmButton label="Demote" confirm={`Remove admin rights from ${u.email}?`} url={url} body={{ action: "demote" }} />
                      ) : (
                        <ConfirmButton label="Promote" confirm={`Make ${u.email} an ADMIN? They will control the whole site.`} url={url} body={{ action: "promote" }} />
                      )}
                      {u.banned ? (
                        <ConfirmButton label="Unban" url={url} body={{ action: "unban" }} />
                      ) : (
                        <ConfirmButton label="Ban" confirm={`Ban ${u.email}? They are logged out everywhere.`} url={url} body={{ action: "ban" }} />
                      )}
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
      <Pagination more={more} page={page} total={total} pageSize={PAGE_SIZE} base="/admin/users" query={{ q }} />
    </div>
  );
}
