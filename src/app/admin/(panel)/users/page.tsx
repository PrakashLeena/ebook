import { z } from "zod";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { buttonClass, formatDateTime, inputClass, PageTitle, Pagination, StatusBadge, TableWrap } from "@/components/admin/ui";
import { PAGE_SIZE, pageParam } from "@/lib/admin/queries";
import { usersCollection } from "@/lib/admin/users";
import { requireAdminPage } from "@/lib/auth/session";
import { Entitlement } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** /admin/users — search, purchases, promote / demote / ban (confirm + audited). */
export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdminPage();
  const sp = await searchParams;
  const q = z.string().trim().max(100).optional().catch(undefined).parse(typeof sp.q === "string" ? sp.q : undefined);
  const page = pageParam(sp.page);

  const users = await usersCollection();
  const filter = q ? { email: { $regex: escapeRegex(q.toLowerCase()) } } : {};
  const [total, rows] = await Promise.all([
    users.countDocuments(filter),
    users
      .find(filter, { projection: { email: 1, name: 1, role: 1, banned: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
  ]);
  const purchases = await Entitlement.aggregate<{ _id: unknown; n: number }>([
    { $match: { userId: trusted({ $in: rows.map((r) => r._id) }), revoked: false } },
    { $group: { _id: "$userId", n: { $sum: 1 } } },
  ]);
  const owned = new Map(purchases.map((p) => [String(p._id), p.n]));

  return (
    <div>
      <PageTitle title="Users" />
      <form className="mb-3 flex gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Search email" className={inputClass} />
        <button className={buttonClass}>Search</button>
      </form>
      <TableWrap>
        <thead>
          <tr>
            <th>Email</th>
            <th>Role</th>
            <th>Purchases</th>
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
                <td>{owned.get(id) ?? 0}</td>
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
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} base="/admin/users" query={{ q }} />
    </div>
  );
}
