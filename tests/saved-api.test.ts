import { beforeEach, describe, expect, it, vi } from "vitest";

// docs/13 B5/B6: Saved API (auth, Origin, ownership, duplicates) and GET /api/me for visitors.
class AuthError extends Error {
  constructor(public readonly status: 401 | 403) {
    super("auth");
  }
}
const requireLibraryUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  AuthError,
  requireLibraryUser: () => requireLibraryUser(),
  authErrorResponse: (e: unknown) => {
    if (e instanceof AuthError) return Response.json({ error: "Unauthorized" }, { status: e.status });
    throw e;
  },
}));
vi.mock("@/lib/db/connect", () => ({ connectDb: vi.fn(async () => ({})) }));
const SavedItem = { exists: vi.fn(), countDocuments: vi.fn(), updateOne: vi.fn(), deleteOne: vi.fn() };
vi.mock("@/lib/db/models", () => ({ SavedItem }));
const openableIds = vi.fn();
vi.mock("@/lib/library/owned", () => ({ openableIds: (u: string, ids: string[]) => openableIds(u, ids) }));
vi.mock("@/lib/library/saved", () => ({ SAVED_MAX: 3, listSaved: vi.fn(async () => []) }));
const rateLimit = vi.fn();
vi.mock("@/lib/security/ratelimit", () => ({ rateLimit: (n: string, id: string) => rateLimit(n, id) }));
vi.mock("@/lib/library/profile", () => ({ profileView: vi.fn(async () => ({ name: "Kavya", email: "k@example.lk", counts: { owned: 1, saved: 2 } })) }));

const ID = "0123456789abcdef01234567";
const req = (method: string, origin: string | null = "http://localhost:3000") =>
  new Request(`http://localhost:3000/api/saved/${ID}`, { method, headers: origin ? { Origin: origin } : {} });
const ctx = (resourceId = ID) => ({ params: Promise.resolve({ resourceId }) });

beforeEach(() => {
  vi.clearAllMocks();
  requireLibraryUser.mockResolvedValue({ user: { id: "u1" } });
  rateLimit.mockResolvedValue({ ok: true });
  openableIds.mockResolvedValue(new Set([ID]));
  SavedItem.exists.mockResolvedValue(null);
  SavedItem.countDocuments.mockResolvedValue(0);
});

describe("PUT / DELETE /api/saved/[resourceId]", () => {
  it("saves an item the student can open (upsert, so a double tap is one row)", async () => {
    const { PUT } = await import("@/app/api/saved/[resourceId]/route");
    const res = await PUT(req("PUT"), ctx());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: true });
    expect(SavedItem.updateOne).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1" }), expect.anything(), { upsert: true });
    SavedItem.exists.mockResolvedValue({ _id: "x" });
    expect((await PUT(req("PUT"), ctx())).status).toBe(200);
    expect(SavedItem.updateOne).toHaveBeenCalledTimes(1);
  });

  it("refuses items the student cannot open: 403 Buy to save", async () => {
    openableIds.mockResolvedValue(new Set());
    const { PUT } = await import("@/app/api/saved/[resourceId]/route");
    const res = await PUT(req("PUT"), ctx());
    expect(res.status).toBe(403);
    expect(SavedItem.updateOne).not.toHaveBeenCalled();
  });

  it("requires a session, a same-site Origin, a valid id and the rate limit", async () => {
    const { PUT, DELETE } = await import("@/app/api/saved/[resourceId]/route");
    expect((await PUT(req("PUT", "https://evil.example"), ctx())).status).toBe(403);
    expect((await PUT(req("PUT"), ctx("not-an-id"))).status).toBe(400);
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 30 });
    expect((await DELETE(req("DELETE"), ctx())).status).toBe(429);
    requireLibraryUser.mockRejectedValueOnce(new AuthError(401));
    expect((await PUT(req("PUT"), ctx())).status).toBe(401);
    expect(SavedItem.updateOne).not.toHaveBeenCalled();
  });

  it("caps the list", async () => {
    SavedItem.countDocuments.mockResolvedValue(3);
    const { PUT } = await import("@/app/api/saved/[resourceId]/route");
    expect((await PUT(req("PUT"), ctx())).status).toBe(409);
  });

  it("unsaves only the caller's own row", async () => {
    const { DELETE } = await import("@/app/api/saved/[resourceId]/route");
    const res = await DELETE(req("DELETE"), ctx());
    expect(await res.json()).toEqual({ saved: false });
    expect(SavedItem.deleteOne).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1" }));
  });
});

describe("GET /api/me", () => {
  it("answers 200 { signedIn: false } for visitors", async () => {
    requireLibraryUser.mockRejectedValueOnce(new AuthError(401));
    const { GET } = await import("@/app/api/me/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedIn: false });
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("returns the profile and counts when signed in", async () => {
    const { GET } = await import("@/app/api/me/route");
    const body = (await (await GET()).json()) as { signedIn: boolean; profile: { counts: { saved: number } } };
    expect(body.signedIn).toBe(true);
    expect(body.profile.counts.saved).toBe(2);
  });
});
