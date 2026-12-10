import Link from "next/link";

import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { DialogActionButton, StaleOrdersButton } from "@/components/admin/DialogActionButton";
import { buttonClass, Card, filterBarClass, formatDateTime, formatLkr, inputClass, PageTitle, Pagination, secondaryButtonClass, StatusBadge, TableWrap } from "@/components/admin/ui";
import { deleteBlocker, MARKABLE, ORDER_SORTS, orderedItems, orderListFilter, orderTimeline } from "@/lib/admin/orders";
import { listWindow, PAGE_SIZE } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, Order } from "@/lib/db/models";
import { ORDER_STATUSES } from "@/shared/i18n/locales";
import { effectiveStatus, isExpiredPending } from "@/lib/payments/expiry";
import { adminOrderListSchema, orderIdSchema } from "@/lib/validation/checkout.schema";

const TONE = { ok: "bg-free", warn: "bg-paid", bad: "bg-margin", info: "bg-ink-2" } as const;

/**
 * /admin/orders (docs/19 T4) — search (order ID / email / phone), status, date range, item, sort,
 * CSV export of the filtered list; table → cards on phones. Order detail: buyer, items, access,
 * timeline (created, notify calls, admin actions). Actions (audited server-side): mark paid
 * (manual, payment ID + reason) · cancel · delete (unpaid, no entitlement) · refund · revoke ·
 * grant · resend library receipt; bulk delete of stale unpaid orders.
 */
export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdminPage();
  const sp = await searchParams;
  const flat = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, (Array.isArray(v) ? v[0] : v) || undefined]));
  const f = adminOrderListSchema.parse(flat);
  const selected = orderIdSchema.optional().catch(undefined).parse(flat.id);
  const { page, more, skip, limit } = listWindow(sp);

  await connectDb();
  const now = new Date();
  const filter = orderListFilter(f, now);
  const [total, orders, detail, items] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ ...ORDER_SORTS[f.sort] }).skip(skip).limit(limit).lean(),
    selected ? Order.findOne({ orderId: selected }).lean() : Promise.resolve(null),
    orderedItems(),
  ]);
  const [access, timeline, blocked] = detail
    ? await Promise.all([Entitlement.findOne({ orderId: detail.orderId }).lean(), orderTimeline(detail), deleteBlocker(detail)])
    : [null, [], null];

  const url = detail ? `/api/admin/orders/${detail.orderId}` : "";
  const paid = detail?.status === "PAID";
  const active = Boolean(access && !access.revoked);
  const query = { q: f.q, status: f.status, from: f.from, to: f.to, item: f.item, sort: f.sort === "new" ? undefined : f.sort };
  const csvHref = `/api/admin/orders/export?${new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])))}`;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Orders">
        <a href={csvHref} className={secondaryButtonClass} download>
          Export CSV
        </a>
      </PageTitle>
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
            <p>Student account: {detail.userId ? "linked" : "not linked"}</p>
            <p>
              Access:{" "}
              {access ? (
                <>
                  {access.revoked ? <StatusBadge status="REVOKED" /> : <StatusBadge status="ACTIVE" />}
                </>
              ) : (
                "none"
              )}
            </p>
            <p className="md:col-span-2">Items: {detail.items.map((i) => `${i.titleSnapshot.en} (${formatLkr(i.priceCents)})`).join(", ")}</p>
            {detail.payhere ? <pre className="overflow-x-auto rounded bg-paper p-2 text-xs md:col-span-2">{JSON.stringify(detail.payhere, null, 2)}</pre> : null}
          </div>
          <h3 className="mt-3 mb-1 text-xs font-bold text-ink-2 uppercase">Timeline</h3>
          <ol className="order-timeline flex flex-col gap-1.5 border-l-2 border-line pl-3 text-xs">
            {timeline.map((e, i) => (
              <li key={i} className="relative">
                <span aria-hidden className={`absolute top-1 -left-[17px] size-2 rounded-full ${TONE[e.tone]}`} />
                <span className="text-ink-2 tabular-nums">{formatDateTime(e.at)}</span> · <b className={e.tone === "bad" ? "text-margin" : ""}>{e.label}</b>
                {e.detail ? <span className="text-ink-2"> — {e.detail}</span> : null}
              </li>
            ))}
            {detail.notifyLog.length === 0 ? <li className="text-ink-2">No PayHere notifications yet.</li> : null}
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {MARKABLE.includes(detail.status) ? (
              <DialogActionButton
                label="Mark as paid (manual)"
                title={`Mark ${detail.orderId} as paid`}
                description={`Only when the money really arrived (bank transfer, or a PayHere payment whose notify never reached us). ${formatLkr(detail.amountCents)} · ${detail.buyer.email}. Grants library access and emails the receipt. Audited.`}
                fields={[
                  { name: "paymentId", label: "PayHere payment ID", required: true, pattern: "[A-Za-z0-9_\\-]{4,64}", placeholder: "320025…", hint: "From the PayHere dashboard, or the bank reference for a transfer." },
                  { name: "reason", label: "Reason", required: true, minLength: 3, maxLength: 200, placeholder: "Notify failed; payment confirmed in PayHere" },
                ]}
                url={url}
                body={{ action: "mark-paid" }}
                className={buttonClass}
              />
            ) : null}
            {detail.status === "PENDING" ? (
              <DialogActionButton
                label="Cancel order"
                title={`Cancel ${detail.orderId}?`}
                description="PENDING → CANCELLED. A late PayHere payment would still be recorded."
                fields={[{ name: "reason", label: "Reason (optional)", maxLength: 200 }]}
                url={url}
                body={{ action: "cancel" }}
              />
            ) : null}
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
                label={active ? "Restore library access" : "Grant access again"}
                confirm={`Restore library access for ${detail.buyer.email}?`}
                method="POST"
                url={url}
                body={{ action: "grant" }}
              />
            ) : null}
            {blocked ? (
              <span className="self-center text-xs text-ink-2" title={blocked}>
                Can&apos;t delete: {blocked}
              </span>
            ) : (
              <DialogActionButton
                label="Delete order"
                title={`Delete ${detail.orderId}?`}
                description="Removes this unpaid order for good (the audit log keeps a summary). Paid, refunded and charged-back orders are never deleted."
                url={url}
                method="DELETE"
                danger
              />
            )}
            {paid && active ? (
              <ConfirmButton
                label="Email library receipt"
                confirm={`Email a Library link to ${detail.buyer.email}?`}
                method="POST"
                url={url}
                body={{ action: "resend-receipt" }}
              />
            ) : null}
          </div>
        </Card>
      ) : null}

      <form className={`${filterBarClass} grid grid-cols-2 gap-2 md:flex md:flex-wrap`} method="get">
        <input name="q" defaultValue={f.q} placeholder="Order ID (EB-…), email or phone" className={`${inputClass} col-span-2 md:min-w-64`} aria-label="Search" />
        <select name="status" defaultValue={f.status ?? ""} className={`${inputClass} md:w-auto`} aria-label="Status">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select name="sort" defaultValue={f.sort} className={`${inputClass} md:w-auto`} aria-label="Sort">
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
          <option value="amount-desc">Amount: high → low</option>
          <option value="amount-asc">Amount: low → high</option>
        </select>
        <label className="flex items-center gap-1 text-xs font-semibold text-ink-2">
          From
          <input type="date" name="from" defaultValue={f.from} className={`${inputClass} md:w-auto`} />
        </label>
        <label className="flex items-center gap-1 text-xs font-semibold text-ink-2">
          To
          <input type="date" name="to" defaultValue={f.to} className={`${inputClass} md:w-auto`} />
        </label>
        <select name="item" defaultValue={f.item ?? ""} className={`${inputClass} col-span-2 md:w-auto md:max-w-72`} aria-label="Item">
          <option value="">All items</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title} ({i.orders})
            </option>
          ))}
        </select>
        <button className={buttonClass}>Filter</button>
        <Link href="/admin/orders" className={secondaryButtonClass}>
          Reset
        </Link>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <StaleOrdersButton />
      </div>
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
      <Pagination more={more} page={page} total={total} pageSize={PAGE_SIZE} base="/admin/orders" query={query} />
    </div>
  );
}
