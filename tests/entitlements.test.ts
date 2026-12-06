import mongoose, { Types, type Query } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/connect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/connect")>()),
  connectDb: vi.fn(async () => mongoose),
}));

const { grantEntitlement, ownsActiveEntitlement } = await import("@/lib/payments/entitlements");

/** Minimal in-memory MongoDB for the `entitlements` collection, incl. the unique (userId, resourceId) semantics. */
type Doc = Record<string, unknown>;
let rows: Doc[] = [];

const same = (a: unknown, b: unknown) => String(a) === String(b);
function matchValue(actual: unknown, cond: unknown): boolean {
  if (cond !== null && typeof cond === "object" && !(cond instanceof Types.ObjectId) && Object.keys(cond).some((k) => k.startsWith("$"))) {
    return Object.entries(cond as Doc).every(([op, arg]) => {
      if (op === "$ne") return !same(actual, arg);
      if (op === "$eq") return same(actual, arg);
      throw new Error(`fake db: unsupported operator ${op}`);
    });
  }
  return same(actual, cond);
}
const matches = (d: Doc, f: Doc) => Object.entries(f).every(([k, c]) => matchValue(d[k], c));

type RunningQuery = Query<unknown, unknown> & { op: string };
function fakeExec(this: RunningQuery) {
  const filter = this.getFilter() as Doc;
  if (mongoose.get("sanitizeFilter")) mongoose.sanitizeFilter(filter);
  const update = (this.getUpdate() ?? {}) as { $set?: Doc; $setOnInsert?: Doc };
  const hit = rows.find((d) => matches(d, filter));
  switch (this.op) {
    case "findOne":
      return Promise.resolve(hit ? { ...hit } : null);
    case "updateOne": {
      if (hit) {
        const before = JSON.stringify(hit);
        Object.assign(hit, update.$set);
        return Promise.resolve({ matchedCount: 1, modifiedCount: JSON.stringify(hit) === before ? 0 : 1, upsertedCount: 0 });
      }
      if (this.getOptions().upsert) {
        rows.push({ ...filter, ...update.$setOnInsert, ...update.$set });
        return Promise.resolve({ matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
      }
      return Promise.resolve({ matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
    }
    default:
      throw new Error(`fake db: unsupported op ${this.op}`);
  }
}

const userId = "user-1";
const resourceId = new Types.ObjectId();

describe("grantEntitlement — one row per (userId, resourceId)", () => {
  beforeEach(() => {
    rows = [];
    vi.spyOn(mongoose.Query.prototype, "exec").mockImplementation(fakeExec as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("creates the first entitlement", async () => {
    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-1" })).toEqual({ status: "created" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ orderId: "EB-1", revoked: false });
  });

  it("double notify / repeated sign-in is idempotent (no duplicate row)", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-1" })).toEqual({ status: "unchanged" });
    expect(rows).toHaveLength(1);
  });

  it("rebuy after refund re-activates the same row with the new orderId", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    rows[0]!.revoked = true; // refunded
    rows[0]!.downloadsUsed = 3;

    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-2" })).toEqual({ status: "reactivated" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ orderId: "EB-2", revoked: false, downloadsUsed: 0 });
  });

  it("a retried notify of the refunded order does NOT undo the refund", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    rows[0]!.revoked = true;

    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-1" })).toEqual({ status: "unchanged" });
    expect(rows[0]!.revoked).toBe(true);
  });

  it("a second paid order for an owned item reports the owner and changes nothing", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-2" })).toEqual({ status: "owned-by-other-order", orderId: "EB-1" });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.orderId).toBe("EB-1");
  });

  it("admin grant (restoreSameOrder) restores a revoked row of the same order", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    rows[0]!.revoked = true;
    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-1", restoreSameOrder: true })).toEqual({ status: "reactivated" });
    expect(rows[0]!.revoked).toBe(false);
  });

  it("admin grant on an owned item is refused (owned-by-other-order → the 409)", async () => {
    await grantEntitlement({ userId, resourceId, orderId: "EB-1" });
    expect(await grantEntitlement({ userId, resourceId, orderId: "EB-ADMIN", restoreSameOrder: true })).toEqual({
      status: "owned-by-other-order",
      orderId: "EB-1",
    });
    expect(rows).toHaveLength(1);
  });
});

describe("ownsActiveEntitlement — checkout 409 only for non-revoked", () => {
  beforeEach(() => {
    rows = [];
    vi.spyOn(mongoose.Query.prototype, "exec").mockImplementation(((function (this: RunningQuery) {
      const filter = this.getFilter() as Doc;
      return Promise.resolve(rows.find((d) => matches(d, filter)) ? { _id: 1 } : null);
    }) as unknown) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("is true for active, false for revoked or missing", async () => {
    expect(await ownsActiveEntitlement(userId, resourceId)).toBe(false);
    rows.push({ userId, resourceId, orderId: "EB-1", revoked: false });
    expect(await ownsActiveEntitlement(userId, resourceId)).toBe(true);
    rows[0]!.revoked = true;
    expect(await ownsActiveEntitlement(userId, resourceId)).toBe(false);
  });
});
