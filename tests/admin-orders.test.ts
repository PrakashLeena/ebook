import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { csvCell, orderListFilter } from "@/lib/admin/orders";
import { adminOrderActionSchema, adminOrderBulkSchema, adminOrderListSchema } from "@/lib/validation/checkout.schema";

const list = (q: Record<string, string>) => adminOrderListSchema.parse(q);
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("admin order actions (docs/19 T4)", () => {
  it("mark-paid needs a PayHere payment ID and a reason", () => {
    expect(adminOrderActionSchema.safeParse({ action: "mark-paid" }).success).toBe(false);
    expect(adminOrderActionSchema.safeParse({ action: "mark-paid", paymentId: "320025123456", reason: "" }).success).toBe(false);
    expect(adminOrderActionSchema.safeParse({ action: "mark-paid", paymentId: "a b", reason: "bank transfer" }).success).toBe(false);
    expect(adminOrderActionSchema.safeParse({ action: "mark-paid", paymentId: { $ne: 1 }, reason: "bank transfer" }).success).toBe(false);
    expect(adminOrderActionSchema.parse({ action: "mark-paid", paymentId: "320025123456", reason: " notify failed " })).toEqual({
      action: "mark-paid",
      paymentId: "320025123456",
      reason: "notify failed",
    });
  });

  it("cancel takes an optional reason; unknown keys are rejected", () => {
    expect(adminOrderActionSchema.parse({ action: "cancel" })).toEqual({ action: "cancel" });
    expect(adminOrderActionSchema.safeParse({ action: "cancel", status: "PAID" }).success).toBe(false);
    expect(adminOrderActionSchema.safeParse({ action: "refund", paymentId: "x" }).success).toBe(false);
  });

  it("bulk stale delete is a dry run by default and never younger than 7 days", () => {
    expect(adminOrderBulkSchema.parse({ action: "delete-stale" })).toEqual({ action: "delete-stale", olderThanDays: 7, dryRun: true });
    expect(adminOrderBulkSchema.safeParse({ action: "delete-stale", olderThanDays: 1 }).success).toBe(false);
  });
});

describe("order list filter", () => {
  it("searches by order ID, email or phone; anything else matches nothing", () => {
    expect(plain(orderListFilter(list({ q: "EB-abcdefgh12345678" })))).toMatchObject({ orderId: "EB-abcdefgh12345678" });
    expect(plain(orderListFilter(list({ q: "Kumar@Example.com" })))).toMatchObject({ "buyer.email": "kumar@example.com" });
    expect(plain(orderListFilter(list({ q: "077 123 4567" })))).toMatchObject({ "buyer.phone": "0771234567" });
    expect(plain(orderListFilter(list({ q: '{"$gt":""}' })))).toMatchObject({ orderId: "__no-match__" });
  });

  it("date range is whole Colombo days; bad values are ignored", () => {
    const f = plain(orderListFilter(list({ from: "2026-12-01", to: "2026-12-09" })));
    expect(f.createdAt).toEqual({ $gte: "2026-11-30T18:30:00.000Z", $lt: "2026-12-09T18:30:00.000Z" });
    expect(plain(orderListFilter(list({ from: "yesterday", item: "nope", sort: "x" })))).toEqual({});
    expect(list({ sort: "amount-desc" }).sort).toBe("amount-desc");
  });

  it("filters by item id", () => {
    expect(String(plain(orderListFilter(list({ item: "64b7f0c2a1b2c3d4e5f60718" })))["items.resourceId"])).toBe("64b7f0c2a1b2c3d4e5f60718");
  });
});

describe("CSV cells", () => {
  it("quotes, doubles quotes and neutralises formulas", () => {
    expect(csvCell('a "b"')).toBe('"a ""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell("+94771234567")).toBe(`"'+94771234567"`);
    expect(csvCell(null)).toBe('""');
  });
});
