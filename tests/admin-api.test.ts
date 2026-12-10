import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Every /api/admin/* route: anonymous → 401, logged-in USER → 403, banned ADMIN → 403,
 * and the service layer is never reached. An ADMIN with a bad body gets 400 (auth passed,
 * Zod rejected) — proving requireAdmin runs before validation and before any DB/R2 work.
 */

process.env.ADMIN_EMAILS = "x@example.com";
const getSessionMock = vi.fn();
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/auth", () => ({ getAuth: () => ({ api: { getSession: getSessionMock } }) }));

// Any call into the services / R2 would be a test failure.
const forbidden = () => {
  throw new Error("service reached without admin");
};
vi.mock("@/lib/admin/resources", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin/resources")>()),
  createResource: vi.fn(forbidden),
  updateResource: vi.fn(forbidden),
  bulkCreateResources: vi.fn(forbidden),
  bulkResourceAction: vi.fn(forbidden),
  findDuplicates: vi.fn(forbidden),
}));
vi.mock("@/lib/admin/catalog", () => ({
  createCatalogEntity: vi.fn(forbidden),
  updateCatalogEntity: vi.fn(forbidden),
  updateDictionaryTerm: vi.fn(forbidden),
}));
vi.mock("@/lib/admin/users", () => ({ applyUserAction: vi.fn(forbidden) }));
vi.mock("@/lib/admin/deleteResource", () => ({
  hardDeleteResource: vi.fn(forbidden),
  hardDeleteResources: vi.fn(forbidden),
  planDeletion: vi.fn(forbidden),
}));
vi.mock("@/lib/payments/orders", () => ({
  refundOrder: vi.fn(forbidden),
  revokeOrderAccess: vi.fn(forbidden),
  grantOrderAccess: vi.fn(forbidden),
  adminResendLink: vi.fn(forbidden),
}));
vi.mock("@/lib/payments/receipt", () => ({ sendDownloadLinkEmail: vi.fn(forbidden) }));
vi.mock("@/lib/admin/orders", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin/orders")>()),
  markOrderPaid: vi.fn(forbidden),
  cancelOrder: vi.fn(forbidden),
  deleteOrder: vi.fn(forbidden),
  deleteStaleOrders: vi.fn(forbidden),
  ordersCsv: vi.fn(forbidden),
}));
// The limiter lives in MongoDB; these tests have no DB, and never reach it before auth anyway.
vi.mock("@/lib/security/ratelimit", async (orig) => ({
  ...(await orig<typeof import("@/lib/security/ratelimit")>()),
  rateLimit: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/r2/presign", () => ({ presignPut: vi.fn(forbidden), presignGet: vi.fn(forbidden) }));

const ID = "64b7f0c2a1b2c3d4e5f60718";
const HOUR = 3_600_000;

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Case = { name: string; method: "GET" | "POST" | "PATCH" | "DELETE"; load: () => Promise<Record<string, unknown>>; params: Record<string, string>; url: string; noBody?: boolean };

const cases: Case[] = [
  { name: "upload-url", method: "POST", load: () => import("@/app/api/admin/upload-url/route"), params: {}, url: "/api/admin/upload-url" },
  { name: "resources (create)", method: "POST", load: () => import("@/app/api/admin/resources/route"), params: {}, url: "/api/admin/resources" },
  { name: "resources/[id]", method: "PATCH", load: () => import("@/app/api/admin/resources/[id]/route"), params: { id: ID }, url: `/api/admin/resources/${ID}` },
  { name: "resources/[id] (hard delete, no ?hard=1)", method: "DELETE", load: () => import("@/app/api/admin/resources/[id]/route"), params: { id: ID }, url: `/api/admin/resources/${ID}` },
  { name: "resources/delete (bulk hard delete)", method: "POST", load: () => import("@/app/api/admin/resources/delete/route"), params: {}, url: "/api/admin/resources/delete" },
  { name: "resources/delete (plan)", method: "GET", load: () => import("@/app/api/admin/resources/delete/route"), params: {}, url: `/api/admin/resources/delete?ids=${ID}` },
  { name: "resources/bulk", method: "POST", load: () => import("@/app/api/admin/resources/bulk/route"), params: {}, url: "/api/admin/resources/bulk" },
  { name: "resources/actions", method: "POST", load: () => import("@/app/api/admin/resources/actions/route"), params: {}, url: "/api/admin/resources/actions" },
  {
    name: "resources/duplicates",
    method: "GET",
    load: () => import("@/app/api/admin/resources/duplicates/route"),
    params: {},
    url: `/api/admin/resources/duplicates?sha256=${"a".repeat(64)}&medium=en`,
  },
  ...(["subjects", "categories", "sources", "presets"] as const).flatMap((entity): Case[] => [
    { name: `catalog/${entity}`, method: "POST", load: () => import("@/app/api/admin/catalog/[entity]/route"), params: { entity }, url: `/api/admin/catalog/${entity}` },
    {
      name: `catalog/${entity}/[id]`,
      method: "PATCH",
      load: () => import("@/app/api/admin/catalog/[entity]/[id]/route"),
      params: { entity, id: ID },
      url: `/api/admin/catalog/${entity}/${ID}`,
    },
  ]),
  { name: "dictionary/[id]", method: "PATCH", load: () => import("@/app/api/admin/dictionary/[id]/route"), params: { id: ID }, url: `/api/admin/dictionary/${ID}` },
  { name: "users/[id]", method: "PATCH", load: () => import("@/app/api/admin/users/[id]/route"), params: { id: ID }, url: `/api/admin/users/${ID}` },
  {
    name: "orders/[orderId] (refund / revoke / grant / resend-link)",
    method: "POST",
    load: () => import("@/app/api/admin/orders/[orderId]/route"),
    params: { orderId: "EB-abcdefgh12345678" },
    url: "/api/admin/orders/EB-abcdefgh12345678",
  },
  {
    name: "orders/[orderId] (delete)",
    method: "DELETE",
    load: () => import("@/app/api/admin/orders/[orderId]/route"),
    params: { orderId: "EB-abcdefgh12345678" },
    url: "/api/admin/orders/EB-abcdefgh12345678",
    noBody: true,
  },
  { name: "resources/[id]/file (admin PDF preview)", method: "GET", load: () => import("@/app/api/admin/resources/[id]/file/route"), params: { id: ID }, url: `/api/admin/resources/${ID}/file` },
  { name: "orders (bulk delete-stale)", method: "POST", load: () => import("@/app/api/admin/orders/route"), params: {}, url: "/api/admin/orders" },
  { name: "orders/export (CSV)", method: "GET", load: () => import("@/app/api/admin/orders/export/route"), params: {}, url: "/api/admin/orders/export?status=PAID" },
];

function session(user: { role?: string; banned?: boolean }, loggedInMsAgo = HOUR) {
  return {
    session: { id: "s", userId: "64b7f0c2a1b2c3d4e5f60799", createdAt: new Date(Date.now() - loggedInMsAgo) },
    user: { id: "64b7f0c2a1b2c3d4e5f60799", email: "x@example.com", ...user },
  };
}

async function call(c: Case, body: unknown = { anything: true }) {
  const mod = await c.load();
  const handler = mod[c.method] as Handler | undefined;
  if (!handler) throw new Error(`${c.name} has no ${c.method} export`);
  const req = new Request(`http://localhost:3000${c.url}`, {
    method: c.method,
    headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    ...(c.method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  return handler(req, { params: Promise.resolve(c.params) });
}

beforeEach(() => getSessionMock.mockReset());

// Import every route once up front: the first cold import pulls in the whole admin graph (Mongoose,
// S3 SDK, …) and could exceed the 5 s per-test timeout when the full suite runs in parallel.
beforeAll(async () => {
  await Promise.all(cases.map((c) => c.load()));
}, 60_000);

describe.each(cases)("/api/admin/$name", (c) => {
  it("401 for anonymous", async () => {
    getSessionMock.mockResolvedValue(null);
    expect((await call(c)).status).toBe(401);
  });

  it("403 for a normal USER", async () => {
    getSessionMock.mockResolvedValue(session({ role: "USER" }));
    expect((await call(c)).status).toBe(403);
  });

  it("403 for a banned ADMIN", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN", banned: true }));
    expect((await call(c)).status).toBe(403);
  });

  it("401 for an ADMIN whose login is older than 12 h", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN" }, 13 * HOUR));
    expect((await call(c)).status).toBe(401);
  });

  if (c.method !== "GET" && !c.noBody) {
    it("ADMIN with an invalid body → 400 (auth passed, Zod rejected, no service call)", async () => {
      getSessionMock.mockResolvedValue(session({ role: "ADMIN" }));
      expect((await call(c, { $where: "1", role: "ADMIN" })).status).toBe(400);
    });
  }
});

describe("admin writes need our Origin", () => {
  it("403 when an ADMIN request comes from another site", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN" }));
    const mod = await import("@/app/api/admin/users/[id]/route");
    const res = await (mod.PATCH as Handler)(
      new Request(`http://localhost:3000/api/admin/users/${ID}`, {
        method: "PATCH",
        headers: { origin: "https://evil.example", "content-type": "application/json" },
        body: JSON.stringify({ action: "promote" }),
      }),
      { params: Promise.resolve({ id: ID }) },
    );
    expect(res.status).toBe(403);
  });
});
