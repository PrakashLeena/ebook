import Link from "next/link";
import { z } from "zod";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { GrantForm } from "@/components/admin/GrantForm";
import { Card, formatDateTime, formatLkr, inputClass, PageTitle, Pagination, StatusBadge, TableWrap, buttonClass } from "@/components/admin/ui";
import { PAGE_SIZE, pageParam } from "@/lib/admin/queries";
import { usersCollection } from "@/lib/admin/users";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Order, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { ORDER_STATUSES } from "@/lib/i18n/locales";
import { effectiveStatus, effectiveStatusFilter, isExpiredPending } from "@/lib/payments/expiry";

/**
 * /admin/orders — list + detail (items, status, PayHere data, notify log).
 * Refund (money back in the PayHere dashboard) / revoke / grant are audited server-side.
 */
export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdminPage();
  const sp = await searchParams;
  const status = z.enum(ORDER_STATUSES).optional().catch(undefined).parse(typeof sp.status === "string" ? sp.status : undefined);
  const selected = z.string().regex(/^EB-[A-Za-z0-9_-]{16}$/).optional().catch(undefined).parse(typeof sp.id === "string" ? sp.id : undefined);
  const page = pageParam(sp.page);

  await connectDb();
  const now = new Date();
  // Built in expiry.ts from the Zod-parsed status; cast to Mongoose's filter type for the overloads.
  const filter = effectiveStatusFilter(status, now) as Parameters<typeof Order.find>[0];
  const [total, orders, detail] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    selected ? Order.findOne({ orderId: selected }).lean() : Promise.resolve(null),
  ]);
  const paid = await Resource.find({ isPaid: true, status: trusted({ $ne: "archived" as const }) }, { title: 1, medium: 1 }).sort({ updatedAt: -1 }).lean();
  const users = await usersCollection();
  const ids = [...new Set([...orders, ...(detail ? [detail] : [])].map((o) => o.userId))];
  const emails = new Map((await users.find({ _id: trusted({ $in: ids }) }, { projection: { email: 1 } }).toArray()).map((u) => [String(u._id), u.email]));

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Orders" />
      {detail ? (
        <Card title={`Order ${detail.orderId}`}>
          <div className="grid gap-2 text-sm md:grid-cols-2">
            <p>
              Status: <StatusBadge status={effectiveStatus(detail, now)} />
              {isExpiredPending(detail, now) ? <span className="text-xs text-ink-2"> (expired — cron not run yet)</span> : null}
            </p>
            <p>Customer: {emails.get(String(detail.userId)) ?? String(detail.userId)}</p>
            <p>Amount: {formatLkr(detail.amountCents)}</p>
            <p>Created: {formatDateTime(detail.createdAt)}</p>
            {detail.paidAt ? <p>Paid: {formatDateTime(detail.paidAt)}</p> : null}
            <p className="md:col-span-2">Items: {detail.items.map((i) => `${i.titleSnapshot.en} (${formatLkr(i.priceCents)})`).join(", ")}</p>
            {detail.payhere ? <pre className="overflow-x-auto rounded bg-paper p-2 text-xs md:col-span-2">{JSON.stringify(detail.payhere, null, 2)}</pre> : null}
          </div>
          <h3 className="mt-3 mb-1 text-xs font-bold text-ink-2 uppercase">Notify log</h3>
          <ul className="text-xs">
            {detail.notifyLog.map((n, i) => (
              <li key={i} className={n.sigValid ? "" : "font-bold text-margin"}>
                {formatDateTime(n.at)} · status {n.statusCode ?? "?"} · signature {n.sigValid ? "valid" : "INVALID"}
              </li>
            ))}
            {detail.notifyLog.length === 0 ? <li className="text-ink-2">No notifications yet.</li> : null}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {detail.status === "PAID" ? (
              <ConfirmButton
                label="Mark refunded + revoke access"
                confirm={`Refund ${detail.orderId}? Access is revoked now. Refund the money in the PayHere dashboard.`}
                method="POST"
                url={`/api/admin/orders/${detail.orderId}`}
                body={{ action: "refund" }}
              />
            ) : null}
            {detail.status === "PAID" && emails.get(String(detail.userId)) ? (
              <ConfirmButton
                label="Revoke access only"
                confirm="Remove access without refunding?"
                method="POST"
                url="/api/admin/entitlements"
                body={{ action: "revoke", email: emails.get(String(detail.userId)), resourceId: String(detail.items[0].resourceId) }}
              />
            ) : null}
          </div>
        </Card>
      ) : null}

      <Card title="Grant or revoke access">
        <GrantForm resources={paid.map((r) => ({ id: String(r._id), title: `${r.title.en} (${r.medium})` }))} />
      </Card>

      <form className="flex gap-2" method="get">
        <select name="status" defaultValue={status ?? ""} className={`${inputClass} w-auto`} aria-label="Status">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button className={buttonClass}>Filter</button>
      </form>
      <TableWrap>
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Item</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.orderId}>
              <td>
                <Link className="underline" href={`/admin/orders?id=${o.orderId}`}>
                  {o.orderId}
                </Link>
              </td>
              <td className="text-xs">{emails.get(String(o.userId)) ?? ""}</td>
              <td className="text-xs">{o.items[0]?.titleSnapshot.en}</td>
              <td className="whitespace-nowrap">{formatLkr(o.amountCents)}</td>
              <td>
                <StatusBadge status={effectiveStatus(o, now)} />
              </td>
              <td className="text-xs whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
            </tr>
          ))}
          {orders.length === 0 ? (
            <tr>
              <td colSpan={6} className="text-center text-ink-2">
                No orders yet (PayHere arrives in Phase 7).
              </td>
            </tr>
          ) : null}
        </tbody>
      </TableWrap>
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} base="/admin/orders" query={{ status }} />
    </div>
  );
}
