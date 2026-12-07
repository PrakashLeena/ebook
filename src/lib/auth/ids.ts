import "server-only";

import { type Collection, type Document, ObjectId } from "mongodb";

/**
 * Better Auth's MongoDB adapter stores `user._id`, `session._id` and every reference
 * (`session.userId`, `account.userId`) as **ObjectId**, while the API hands us string ids
 * (`session.user.id`). Querying the native collections with the string matched nothing — every
 * student failed the device check with 401 (docs/16 F2). Always go through these helpers.
 */

export const isAuthId = (id: string) => /^[0-9a-f]{24}$/i.test(id);

/** The stored `_id` of a Better Auth user / session. Throws on a non-ObjectId id (validate params first). */
export function authId(id: string): ObjectId {
  if (!isAuthId(id)) throw new Error("invalid auth id");
  return new ObjectId(id);
}

/** Filter value for a reference field (`userId`) that matches either stored form (ObjectId or legacy string). */
export function authRef(id: string): { $in: (ObjectId | string)[] } {
  // trusted-check-ignore: only used on raw driver collections (Better Auth's), never via Mongoose
  return { $in: isAuthId(id) ? [new ObjectId(id), id] : [id] };
}

/** Max active student sessions (docs/10 C1): signing in on a third device signs out the oldest. */
export const STUDENT_SESSION_LIMIT = 2;

type SessionRow = { _id: ObjectId; createdAt?: Date };

/** Ids (as strings) of the user's active sessions, newest first, at most `limit`. */
export async function activeSessionIds(sessions: Collection<Document>, userId: string, limit = STUDENT_SESSION_LIMIT): Promise<string[]> {
  const rows = await sessions
    // trusted-check-ignore: raw driver collection (not sanitized)
    .find({ userId: authRef(userId), expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .project<SessionRow>({ _id: 1 })
    .toArray();
  return rows.map((r) => String(r._id));
}

/**
 * Keep the `keep` newest active sessions of a student and delete the rest (oldest first). Called
 * right after a session is created, so an active device is never silently locked out: the
 * device that loses its session is the one that signed in longest ago. Returns how many went.
 */
export async function rotateStudentSessions(sessions: Collection<Document>, userId: string, keep = STUDENT_SESSION_LIMIT): Promise<number> {
  const rows = await sessions
    // trusted-check-ignore: raw driver collection (not sanitized)
    .find({ userId: authRef(userId), expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .project<SessionRow>({ _id: 1 })
    .toArray();
  const extra = rows.slice(keep).map((r) => r._id);
  if (extra.length === 0) return 0;
  // trusted-check-ignore: raw driver collection (not sanitized)
  const res = await sessions.deleteMany({ _id: { $in: extra } });
  return res.deletedCount ?? 0;
}
