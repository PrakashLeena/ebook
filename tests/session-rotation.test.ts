import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activeSessionIds, authId, authRef, rotateStudentSessions } from "@/lib/auth/ids";

/**
 * docs/16 F2: Better Auth stores session.userId as ObjectId; the device check used the string id
 * and rejected every student (401 on the phone). Also: signing in on a 3rd device signs out the
 * oldest at sign-in time, never the device in use.
 */

type Row = { _id: ObjectId; userId: ObjectId | string; createdAt: Date; expiresAt: Date };

/** Just enough of a driver Collection for find().sort().limit().project().toArray() and deleteMany. */
function fakeSessions(rows: Row[]) {
  const matches = (r: Row, f: Record<string, unknown>) => {
    const uid = f.userId as { $in: (ObjectId | string)[] } | string;
    const ids = typeof uid === "object" ? uid.$in : [uid];
    const sameId = ids.some((v) => (v instanceof ObjectId && r.userId instanceof ObjectId ? v.equals(r.userId) : v === r.userId));
    const exp = (f.expiresAt as { $gt: Date } | undefined)?.$gt;
    return sameId && (!exp || r.expiresAt > exp);
  };
  return {
    rows,
    find(f: Record<string, unknown>) {
      let out = rows.filter((r) => matches(r, f));
      const cursor = {
        sort(s: { createdAt: 1 | -1 }) {
          out = [...out].sort((a, b) => (a.createdAt.getTime() - b.createdAt.getTime()) * s.createdAt);
          return cursor;
        },
        limit(n: number) {
          out = out.slice(0, n);
          return cursor;
        },
        project() {
          return cursor;
        },
        toArray: async () => out,
      };
      return cursor;
    },
    deleteMany: vi.fn(async (f: { _id: { $in: ObjectId[] } }) => {
      const before = rows.length;
      for (let i = rows.length - 1; i >= 0; i--) if (f._id.$in.some((id) => id.equals(rows[i]._id))) rows.splice(i, 1);
      return { deletedCount: before - rows.length };
    }),
  };
}

const USER = new ObjectId();
const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const future = new Date(Date.now() + 30 * 864e5);
const session = (createdAt: Date, userId: ObjectId | string = USER): Row => ({ _id: new ObjectId(), userId, createdAt, expiresAt: future });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- fake implements only what ids.ts calls
const asCollection = (f: ReturnType<typeof fakeSessions>) => f as any;

let phone: Row;
let pc: Row;
beforeEach(() => {
  phone = session(day(5));
  pc = session(day(6));
});

describe("auth ids", () => {
  it("authRef matches both the stored ObjectId and a legacy string", () => {
    const hex = USER.toHexString();
    const ref = authRef(hex);
    expect(ref.$in).toHaveLength(2);
    expect((ref.$in[0] as ObjectId).equals(USER)).toBe(true);
    expect(ref.$in[1]).toBe(hex);
    expect(authRef("not-an-object-id").$in).toEqual(["not-an-object-id"]);
    expect(authId(hex).equals(USER)).toBe(true);
    expect(() => authId("x")).toThrow();
  });
});

describe("device check (requireLibraryUser) — ObjectId-stored sessions", () => {
  it("finds the phone's session by the string user id (was 401 before F2)", async () => {
    const coll = fakeSessions([phone]);
    expect(await activeSessionIds(asCollection(coll), USER.toHexString())).toEqual([String(phone._id)]);
  });

  it("only the newest two are allowed; expired sessions don't count", async () => {
    const old = session(day(1));
    const expired = { ...session(day(7)), expiresAt: new Date(Date.now() - 1000) };
    const coll = fakeSessions([old, phone, pc, expired]);
    expect(await activeSessionIds(asCollection(coll), USER.toHexString())).toEqual([String(pc._id), String(phone._id)]);
  });
});

describe("sign-in rotation (session.create.after)", () => {
  it("a 3rd sign-in removes the oldest session, keeps the two newest", async () => {
    const tablet = session(day(7));
    const coll = fakeSessions([phone, pc, tablet]);
    expect(await rotateStudentSessions(asCollection(coll), USER.toHexString())).toBe(1);
    expect(coll.rows.map((r) => String(r._id))).toEqual([String(pc._id), String(tablet._id)]);
  });

  it("two or fewer sessions: nothing deleted, no delete call", async () => {
    const coll = fakeSessions([phone, pc]);
    expect(await rotateStudentSessions(asCollection(coll), USER.toHexString())).toBe(0);
    expect(coll.deleteMany).not.toHaveBeenCalled();
  });

  it("leaves other users' sessions alone", async () => {
    const other = session(day(1), new ObjectId());
    const coll = fakeSessions([other, phone, pc, session(day(7))]);
    await rotateStudentSessions(asCollection(coll), USER.toHexString());
    expect(coll.rows).toContain(other);
    expect(coll.rows).not.toContain(phone);
  });
});
