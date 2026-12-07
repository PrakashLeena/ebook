import { Types } from "mongoose";
import { z } from "zod";

import { buttonClass, filterBarClass, formatDateTime, inputClass, PageTitle, Pagination, TableWrap } from "@/components/admin/ui";
import { listWindow, PAGE_SIZE } from "@/lib/admin/queries";
import { usersCollection } from "@/lib/admin/users";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { AuditLog } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";

/** /admin/audit — append-only audit log, newest first, filter by action. */
export default async function AdminAudit({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdminPage();
  const sp = await searchParams;
  const action = z
    .string()
    .regex(/^[a-z]+(?:\.[a-z-]+)*$/)
    .max(64)
    .optional()
    .catch(undefined)
    .parse(typeof sp.action === "string" && sp.action ? sp.action : undefined);
  const { page, more, skip, limit } = listWindow(sp);

  await connectDb();
  const actions: string[] = (await AuditLog.distinct("action")).sort();
  // "resource" matches every resource.* action; a full action matches exactly.
  const filter = action ? { action: action.includes(".") ? action : trusted({ $regex: `^${action}\\.` }) } : {};
  const [total, rows] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter).sort({ at: -1 }).skip(skip).limit(limit).lean(),
  ]);

  const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean).map(String))];
  const users = await usersCollection();
  // trusted-check-ignore: raw driver (Better Auth user collection), not sanitized
  const actors = await users.find({ _id: { $in: actorIds.map((id) => new Types.ObjectId(id)) } }, { projection: { email: 1 } }).toArray();
  const email = new Map(actors.map((a) => [String(a._id), a.email]));
  const prefixes = [...new Set(actions.map((a) => a.split(".")[0]))];

  return (
    <div>
      <PageTitle title="Audit log" />
      <form className={`${filterBarClass} flex flex-wrap gap-2`} method="get">
        <select name="action" defaultValue={action ?? ""} className={`${inputClass} w-auto`} aria-label="Action">
          <option value="">All actions</option>
          {prefixes.map((p) => (
            <option key={p} value={p}>
              {p}.*
            </option>
          ))}
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <button className={buttonClass}>Filter</button>
      </form>
      <TableWrap>
        <thead>
          <tr>
            <th>When</th>
            <th>Who</th>
            <th>Action</th>
            <th>Target</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r._id)}>
              <td className="text-xs whitespace-nowrap">{formatDateTime(r.at)}</td>
              <td className="text-xs">{r.actorId ? (email.get(String(r.actorId)) ?? String(r.actorId)) : "system"}</td>
              <td className="font-semibold">{r.action}</td>
              <td className="text-xs">
                {r.targetType}
                <span className="block break-all text-ink-2">{r.targetId}</span>
              </td>
              <td className="max-w-[360px] text-xs">
                {r.before !== undefined || r.after !== undefined ? (
                  <details>
                    <summary className="cursor-pointer">details</summary>
                    <pre className="mt-1 overflow-x-auto rounded bg-paper p-2 text-[11px] whitespace-pre-wrap">
                      {JSON.stringify({ before: r.before, after: r.after }, null, 2)}
                    </pre>
                  </details>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination more={more} page={page} total={total} pageSize={PAGE_SIZE} base="/admin/audit" query={{ action }} />
    </div>
  );
}
