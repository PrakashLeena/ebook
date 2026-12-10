import { ORDER_SORTS, orderListFilter, ordersCsv } from "@/lib/admin/orders";
import { withAdmin } from "@/lib/auth/route";
import { effectiveStatus } from "@/lib/payments/expiry";
import { audit } from "@/lib/security/audit";
import { adminOrderListSchema } from "@/lib/validation/checkout.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?q&status&from&to&item&sort — the filtered order list as CSV (≤ 10 000 rows, audited). */
export const GET = withAdmin(async (request, _ctx, admin) => {
  const sp = new URL(request.url).searchParams;
  const f = adminOrderListSchema.parse(Object.fromEntries([...sp].map(([k, v]) => [k, v || undefined])));
  const now = new Date();
  const csv = await ordersCsv(orderListFilter(f, now), { ...ORDER_SORTS[f.sort] }, (o) => effectiveStatus(o, now));
  await audit({ actorId: admin.id, action: "order.export", targetType: "order", targetId: "csv", after: { filters: f, rows: csv.split("\r\n").length - 2 } });
  const day = now.toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sl-book-orders-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
