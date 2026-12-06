import mongoose, { Types, type Query } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Keep the real module (it turns on mongoose `sanitizeFilter`), but never open a connection.
vi.mock("@/lib/db/connect", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/connect")>()),
  connectDb: vi.fn(async () => mongoose),
}));

const { attachGuestOrders } = await import("@/lib/auth/student-accounts");

/**
 * A tiny in-memory stand-in for MongoDB. Queries are built by the real models, so the filter
 * we match against is the one mongoose would send — after `sanitizeFilter` rewrote it. A raw
 * `{ $exists: false }` arrives here as `{ $eq: { $exists: false } }` and matches nothing,
 * exactly as it would on the server.
 */
type Doc = Record<string, unknown>;
const store: Record<string, Doc[]> = {};

const get = (doc: Doc, path: string): unknown =>
  path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Doc)[k] : undefined), doc);

const isOperatorObject = (v: unknown): v is Doc =>
  v !== null && typeof v === "object" && !(v instanceof RegExp) && !(v instanceof Types.ObjectId) && Object.keys(v).some((k) => k.startsWith("$"));

function matchValue(actual: unknown, cond: unknown): boolean {
  if (cond instanceof RegExp) return typeof actual === "string" && cond.test(actual);
  if (isOperatorObject(cond)) {
    return Object.entries(cond).every(([op, arg]) => {
      if (op === "$eq") return JSON.stringify(actual) === JSON.stringify(arg); // object arg never equals a string
      if (op === "$ne") return JSON.stringify(actual) !== JSON.stringify(arg);
      if (op === "$exists") return (actual !== undefined) === Boolean(arg);
      throw new Error(`fake db: unsupported operator ${op}`);
    });
  }
  return JSON.stringify(actual) === JSON.stringify(cond);
}

const matches = (doc: Doc, filter: Doc) => Object.entries(filter).every(([path, cond]) => matchValue(get(doc, path), cond));

/** `op` exists at runtime ("find", "updateMany"…) but is missing from Mongoose's Query types. */
type RunningQuery = Query<unknown, unknown> & { op: string };

function fakeExec(this: RunningQuery) {
  const coll = (store[this.model.collection.collectionName] ??= []);
  // Real exec() sanitizes in _castConditions(); do the same step here (trusted() values survive it).
  const filter = this.getFilter() as Doc;
  if (mongoose.get("sanitizeFilter")) mongoose.sanitizeFilter(filter);
  const update = (this.getUpdate() ?? {}) as { $set?: Doc; $setOnInsert?: Doc };
  const hits = coll.filter((d) => matches(d, filter));
  switch (this.op) {
    case "find":
      return Promise.resolve(hits.map((d) => ({ ...d })));
    case "updateMany":
      for (const d of hits) Object.assign(d, update.$set);
      return Promise.resolve({ matchedCount: hits.length, modifiedCount: hits.length });
    case "findOne":
      return Promise.resolve(hits[0] ? { ...hits[0] } : null);
    case "updateOne": {
      if (hits[0]) {
        Object.assign(hits[0], update.$set);
        return Promise.resolve({ matchedCount: 1, modifiedCount: update.$set ? 1 : 0, upsertedCount: 0 });
      }
      if (this.getOptions().upsert) {
        coll.push({ ...filter, ...update.$setOnInsert, ...update.$set });
        return Promise.resolve({ matchedCount: 0, modifiedCount: 0, upsertedCount: 1 });
      }
      return Promise.resolve({ matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
    }
    default:
      throw new Error(`fake db: unsupported op ${this.op}`);
  }
}

const resourceId = new Types.ObjectId();
const guestOrder = (orderId: string, email: string, status = "PAID"): Doc => ({
  orderId,
  status,
  buyer: { email },
  items: [{ resourceId }],
});

describe("attachGuestOrders (student sign-in)", () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.spyOn(mongoose.Query.prototype, "exec").mockImplementation(fakeExec as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("runs with the app's sanitizeFilter setting on", () => {
    expect(mongoose.get("sanitizeFilter")).toBe(true);
  });

  it("links a paid guest order bought with the same email and grants an entitlement", async () => {
    store.orders = [guestOrder("EB-AAAA1111", "Student@Example.com")];

    await attachGuestOrders("user-1", "  student@example.com ");

    expect(store.orders[0]).toMatchObject({ orderId: "EB-AAAA1111", userId: "user-1" });
    expect(store.entitlements).toEqual([
      expect.objectContaining({ orderId: "EB-AAAA1111", userId: "user-1", resourceId, revoked: false }),
    ]);
  });

  it("never re-links an order that already belongs to another account", async () => {
    store.orders = [{ ...guestOrder("EB-BBBB2222", "student@example.com"), userId: "someone-else" }];

    await attachGuestOrders("user-1", "student@example.com");

    expect(store.orders[0]!.userId).toBe("someone-else");
    expect(store.entitlements ?? []).toEqual([]);
  });

  it("links unpaid orders but grants entitlements only for PAID ones, and ignores other emails", async () => {
    store.orders = [guestOrder("EB-CCCC3333", "student@example.com", "PENDING"), guestOrder("EB-DDDD4444", "other@example.com")];

    await attachGuestOrders("user-1", "student@example.com");

    expect(store.orders[0]!.userId).toBe("user-1");
    expect(store.orders[1]!.userId).toBeUndefined();
    expect(store.entitlements ?? []).toEqual([]);
  });
});
