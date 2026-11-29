import Link from "next/link";
import { z } from "zod";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { buttonClass, Card, formatDateTime, formatLkr, inputClass, PageTitle, Pagination, StatusBadge, TableWrap } from "@/components/admin/ui";
import { PAGE_SIZE, pageParam } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order, Resource } from "@/lib/db/models";
import { ORDER_STATUSES } from "@/lib/i18n/locales";
import { effectiveStatus, effectiveStatusFilter, isExpiredPending } from "@/lib/payments/expiry";
import { buyerEmail, orderIdSchema } from "@/lib/validation/checkout.schema";

/** "EB-…" → that order; anything with "@" → buyer email (exact, lowercased). Zod-parsed, never raw. */
function searchFilter(q: string | undefined): Record<string, string> {
  if (!q) return {};
  const id = orderIdSchema.safeParse(q);
  if (id.success) return { orderId: id.data };
  const email = buyerEmail.safeParse(q);
  return email.success ? { "buyer.email": email.data } : { orderId: "__no-match__" };
}

/**
 * /admin/orders — guest orders: buyer name / email / phone, items, status, PayHere data, notify
 * log, access (downloads used / revoked). Per-order actions (audited server-side):
 * refund · revoke · grant (restore + reset counter) · resend link (rotates the token).
 */
export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdminPage();
  const sp = await searchParams;
  const status = z.enum(ORDER_STATUSES).optional().catch(undefined).parse(typeof sp.status === "string" ? sp.status : undefined);
  const q = z.string().trim().max(200).optional().catch(undefined).parse(typeof sp.q === "string" && sp.q ? sp.q : undefined);
  const selected = orderIdSchema.optional().catch(undefined).parse(typeof sp.id === "string" ? sp.id : undefined);
  const page = pageParam(sp.page);

  await connectDb();
  const now = new Date();
  // Built in expiry.ts / searchFilter() from Zod-parsed values; cast to Mongoose's filter type for the overloads.
  const filter = { ...effectiveStatusFilter(status, now), ...searchFilter(q) } as Parameters<typeof Order.find>[0];
  const [total, orders, detail] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter, { checkoutNonceHash: 0, downloadTokenHash: 0, returnLinkSealed: 0 }).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    selected ? Order.findOne({ orderId: selected }, { checkoutNonceHash: 0, downloadTokenHash: 0, returnLinkSealed: 0 }).lean() : Promise.resolve(null),
  ]);
  const [access, resource] = detail
    ? await Promise.all([
        Entitlement.findOne({ orderId: detail.orderId }).lean(),
        Resource.findById(detail.items[0].resourceId, { maxDownloadsPerPurchase: 1 }).lean(),
      ])
    : [null, null];

  const url = detail ? `/api/admin/orders/${detail.orderId}` : "";
  const paid = detail?.status === "PAID";
  const active = Boolean(access && !access.revoked);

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
            <p>Amount: {formatLkr(detail.amountCents)}</p>
            <p>
              Buyer: {detail.buyer.firstName} {detail.buyer.lastName}
            </p>
            <p>
              Email: <a className="underline" href={`mailto:${detail.buyer.email}`}>{detail.buyer.email}</a>
            </p>
            <p>
              Phone: <a className="underline" href={`tel:${detail.buyer.phone}`}>{detail.buyer.phone}</a>
            </p>
            <p>Language: {detail.lang ?? "—"}</p>
            <p>Created: {formatDateTime(detail.createdAt)}</p>
            {detail.paidAt ? <p>Paid: {formatDateTime(detail.paidAt)}</p> : null}
            <p>Link issued: {detail.downloadTokenIssuedAt ? formatDateTime(detail.downloadTokenIssuedAt) : "—"}</p>
            <p>
              Access:{" "}
              {access ? (
                <>
                  {access.revoked ? <StatusBadge status="REVOKED" /> : <StatusBadge status="ACTIVE" />} · downloads {access.downloadsUsed}/{resource?.maxDownloadsPerPurchase ?? "?"}
                </>
              ) : (
                "none"
              )}
            </p>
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
            {paid ? (
              <ConfirmButton
                label="Mark refunded + revoke access"
                confirm={`Refund ${detail.orderId}? Access is revoked now. Refund the money in the PayHere dashboard.`}
                method="POST"
                url={url}
                body={{ action: "refund" }}
              />
            ) : null}
            {paid && active ? (
              <ConfirmButton label="Revoke access only" confirm="Remove access without refunding? Existing links will return 403." method="POST" url={url} body={{ action: "revoke" }} />
            ) : null}
            {paid ? (
              <ConfirmButton
                label={active ? "Reset download counter" : "Grant access again"}
                confirm={`Restore access for ${detail.buyer.email} and reset the download counter?`}
                method="POST"
                url={url}
                body={{ action: "grant" }}
              />
            ) : null}
            {paid && active ? (
              <ConfirmButton
                label="Email a new link"
                confirm={`Email a NEW download link to ${detail.buyer.email}? Older links stop working.`}
                method="POST"
                url={url}
                body={{ action: "resend-link" }}
              />
            ) : null}
          </div>
        </Card>
      ) : null}

      <form className="flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Order id (EB-…) or buyer email" className={`${inputClass} w-auto min-w-64`} />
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
            <th>Buyer</th>
            <th>Email / phone</th>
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
              <td className="text-xs">
                {o.buyer?.firstName} {o.buyer?.lastName}
              </td>
              <td className="text-xs">
                {o.buyer?.email}
                <span className="block text-ink-2">{o.buyer?.phone}</span>
              </td>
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
              <td colSpan={7} className="text-center text-ink-2">
                No orders match.
              </td>
            </tr>
          ) : null}
        </tbody>
      </TableWrap>
      <Pagination page={page} total={total} pageSize={PAGE_SIZE} base="/admin/orders" query={{ status, q }} />
    </div>
  );
}
