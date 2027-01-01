import Link from "next/link";

import { Card, formatDateTime, formatLkr, PageTitle, StatusBadge } from "@/components/admin/ui";
import { daysAgo, startOfMonth } from "@/lib/admin/queries";
import { requireAdminPage } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { DownloadEvent, Order, Resource } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";

async function loadDashboard() {
  await connectDb();
  return Promise.all([
    Resource.aggregate<{ _id: { level: string; medium: string }; n: number }>([
      { $match: { status: { $ne: "archived" } } },
      { $group: { _id: { level: "$level", medium: "$medium" }, n: { $sum: 1 } } },
    ]),
    Resource.countDocuments({ status: "draft" }),
    Resource.countDocuments({ status: "published" }),
    Resource.countDocuments({ status: "published", isPaid: true }),
    DownloadEvent.countDocuments({ at: trusted({ $gte: daysAgo(7) }) }),
    DownloadEvent.countDocuments({ at: trusted({ $gte: daysAgo(30) }) }),
    DownloadEvent.aggregate<{ _id: string; n: number }>([
      { $match: { at: { $gte: daysAgo(15) } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$at", timezone: "Asia/Colombo" } }, n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate<{ total: number; n: number }>([
      { $match: { status: "PAID", paidAt: { $gte: startOfMonth() } } },
      { $group: { _id: null, total: { $sum: "$amountCents" }, n: { $sum: 1 } } },
    ]),
    Order.find({}, { orderId: 1, amountCents: 1, status: 1, createdAt: 1, items: 1 }).sort({ createdAt: -1 }).limit(5).lean(),
    Order.countDocuments({ notifyLog: trusted({ $elemMatch: { sigValid: false, at: { $gte: daysAgo(7) } } }) }),
  ]);
}

/** Last 14 calendar days (Asia/Colombo), oldest first, zero-filled. */
function fillDays(rows: { _id: string; n: number }[]) {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" });
  const counts = new Map(rows.map((d) => [d._id, d.n]));
  const now = Date.now();
  return Array.from({ length: 14 }, (_, i) => {
    const key = fmt.format(new Date(now - (13 - i) * 86_400_000));
    return { _id: key, n: counts.get(key) ?? 0 };
  });
}

/** /admin — counts, downloads (7/30 days), revenue this month, recent orders, failed signatures. */
export default async function AdminDashboard() {
  await requireAdminPage();
  const [byLevelMedium, drafts, published, paid, dl7, dl30, perDayRaw, revenue, recent, failedSigs] = await loadDashboard();
  // One row per calendar day (Asia/Colombo) for the last 14 days, zero-filled, so every date shows its real count.
  const perDay = fillDays(perDayRaw);

  const levels = ["al", "ol", "grade"];
  const mediums = ["ta", "en", "si"];
  const count = (l: string, m: string) => byLevelMedium.find((r) => r._id.level === l && r._id.medium === m)?.n ?? 0;
  const maxDay = Math.max(1, ...perDay.map((d) => d.n));

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Dashboard" />
      {failedSigs > 0 ? (
        <p role="alert" className="rounded-lg border-2 border-margin bg-margin/10 p-3 text-sm font-bold text-margin">
          {failedSigs} order(s) received PayHere notifications with an INVALID signature in the last 7 days.{" "}
          <Link className="underline" href="/admin/orders">
            Check orders
          </Link>
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Resources">
          <p className="text-sm">
            {published} published · {paid} paid ·{" "}
            <Link className="underline" href="/admin/resources?status=draft">
              {drafts} drafts
            </Link>
          </p>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-xs text-ink-2">
                <th className="text-left">Level</th>
                {mediums.map((m) => (
                  <th key={m} className="text-right">
                    {m.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {levels.map((l) => (
                <tr key={l}>
                  <td>{l.toUpperCase()}</td>
                  {mediums.map((m) => (
                    <td key={m} className="text-right">
                      {count(l, m)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Downloads">
          <p className="text-sm">
            Last 7 days: <b>{dl7}</b> · last 30 days: <b>{dl30}</b>
          </p>
          <ul className="mt-2 flex flex-col gap-0.5 text-xs">
            {perDay.map((d) => (
              <li key={d._id} className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-ink-2">{d._id.slice(5)}</span>
                <span className="h-2.5 rounded bg-ink" style={{ width: `${Math.round((d.n / maxDay) * 100)}%` }} aria-hidden />
                <span>{d.n}</span>
              </li>
            ))}
            {perDayRaw.length === 0 ? <li className="text-ink-2">No downloads in the last 14 days.</li> : null}
          </ul>
        </Card>
        <Card title="Revenue this month">
          <p className="text-2xl font-bold">{formatLkr(revenue[0]?.total ?? 0)}</p>
          <p className="text-sm text-ink-2">{revenue[0]?.n ?? 0} paid order(s)</p>
        </Card>
      </div>

      <Card title="Recent orders">
        <ul className="flex flex-col gap-1 text-sm">
          {recent.map((o) => (
            <li key={o.orderId} className="flex flex-wrap items-center gap-2">
              <Link className="underline" href={`/admin/orders?id=${o.orderId}`}>
                {o.orderId}
              </Link>
              <StatusBadge status={o.status} />
              <span>{formatLkr(o.amountCents)}</span>
              <span className="text-xs text-ink-2">{formatDateTime(o.createdAt)}</span>
            </li>
          ))}
          {recent.length === 0 ? <li className="text-ink-2">No orders yet.</li> : null}
        </ul>
      </Card>
    </div>
  );
}
