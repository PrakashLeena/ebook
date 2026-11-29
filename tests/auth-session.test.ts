import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Mocks: no Next request context, no Better Auth / DB ─────────────────────────────────────
process.env.ADMIN_EMAILS = "a@example.com, Boss@Example.com";
const getSessionMock = vi.fn();

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/auth", () => ({
  getAuth: () => ({ api: { getSession: getSessionMock } }),
}));

const { ADMIN_FRESH_MS, AuthError, assertAdmin, authErrorResponse, requireAdmin } = await import("@/lib/auth/session");

type FakeSession = import("@/lib/auth/session").AppSession;

const HOUR = 60 * 60 * 1000;

function session(user: { role?: string; banned?: boolean; email?: string }, loggedInMsAgo = HOUR): FakeSession {
  return {
    session: { id: "s1", userId: "u1", createdAt: new Date(Date.now() - loggedInMsAgo) },
    user: { id: "u1", email: "a@example.com", ...user },
  } as unknown as FakeSession;
}

async function errorOf(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    return err as InstanceType<typeof AuthError>;
  }
  throw new Error("expected an AuthError");
}

beforeEach(() => getSessionMock.mockReset());

describe("requireAdmin", () => {
  it("returns the user for a fresh, non-banned ADMIN", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN" }));
    await expect(requireAdmin()).resolves.toMatchObject({ id: "u1", role: "ADMIN" });
  });

  it("401 when not logged in", async () => {
    getSessionMock.mockResolvedValue(null);
    const err = await errorOf(requireAdmin);
    expect(err).toBeInstanceOf(AuthError);
    expect([err.status, err.reason]).toEqual([401, "unauthenticated"]);
  });

  it("403 for a normal USER", async () => {
    getSessionMock.mockResolvedValue(session({ role: "USER" }));
    expect((await errorOf(requireAdmin)).status).toBe(403);
  });

  it("403 when role is missing (never default to admin)", async () => {
    getSessionMock.mockResolvedValue(session({}));
    expect((await errorOf(requireAdmin)).status).toBe(403);
  });

  it("403 for a banned ADMIN", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN", banned: true }));
    const err = await errorOf(requireAdmin);
    expect([err.status, err.reason]).toEqual([403, "banned"]);
  });

  it("401 'stale' when the admin logged in more than 12 h ago", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN" }, ADMIN_FRESH_MS + 60_000));
    const err = await errorOf(requireAdmin);
    expect([err.status, err.reason]).toEqual([401, "stale"]);
  });

  it("does not accept a role-looking value in other fields", async () => {
    getSessionMock.mockResolvedValue(session({ role: "admin" })); // wrong case
    expect((await errorOf(requireAdmin)).status).toBe(403);
  });

  it("maps AuthError to JSON responses and rethrows other errors", async () => {
    expect(authErrorResponse(new AuthError(401, "unauthenticated")).status).toBe(401);
    expect(authErrorResponse(new AuthError(403, "forbidden")).status).toBe(403);
    expect(() => authErrorResponse(new Error("db down"))).toThrow("db down");
  });
});

describe("ADMIN_EMAILS allow-list", () => {
  it("403 for an ADMIN role whose email is no longer in ADMIN_EMAILS", async () => {
    getSessionMock.mockResolvedValue(session({ role: "ADMIN", email: "former@example.com" }));
    const err = await errorOf(requireAdmin);
    expect([err.status, err.reason]).toEqual([403, "forbidden"]);
  });

  it("compares emails case-insensitively", () => {
    expect(assertAdmin(session({ role: "ADMIN", email: "Boss@Example.COM" }), ["boss@example.com"])).toMatchObject({ role: "ADMIN" });
    expect(() => assertAdmin(session({ role: "ADMIN", email: "boss@example.com" }), [])).toThrow(AuthError);
  });
});
