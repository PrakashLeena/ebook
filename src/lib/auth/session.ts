import "server-only";

import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import { serverEnv } from "@/lib/env";
import { connectDb } from "@/lib/db/connect";

import { isAdminEmail } from "./admin-gate";
import { activeSessionIds } from "./ids";
import { getAuth, type Auth } from "./auth";
import { adminLoginPath } from "./redirect";

export type AppSession = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type AppUser = AppSession["user"] & { role?: string | null; banned?: boolean | null };

/** Admin sessions must be younger than this (docs/06-security.md §1) — else re-authenticate. */
export const ADMIN_FRESH_MS = 12 * 60 * 60 * 1000;

export class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403,
    public readonly reason: "unauthenticated" | "device_limit" | "stale" | "banned" | "forbidden",
  ) {
    super(reason);
    this.name = "AuthError";
  }
}

/** Current session (cookie → DB), deduped per request. */
export const getSession = cache(async (): Promise<AppSession | null> => {
  return (await getAuth()).api.getSession({ headers: await headers() });
});

// ── Pure checks (unit-tested) ───────────────────────────────────────────────────────────────

export function assertUser(session: AppSession | null): AppUser {
  if (!session) throw new AuthError(401, "unauthenticated");
  const user = session.user as AppUser;
  if (user.banned) throw new AuthError(403, "banned");
  return user;
}

/** ADMIN role, email still in ADMIN_EMAILS, not banned, and logged in within the last 12 h. */
export function assertAdmin(session: AppSession | null, adminEmails: readonly string[], now: number = Date.now()): AppUser {
  const user = assertUser(session);
  if (user.role !== "ADMIN" || !isAdminEmail(user.email, adminEmails)) throw new AuthError(403, "forbidden");
  const loggedInAt = new Date(session!.session.createdAt).getTime();
  if (!Number.isFinite(loggedInAt) || now - loggedInAt > ADMIN_FRESH_MS) throw new AuthError(401, "stale");
  return user;
}

// ── For route handlers / Server Actions: throw AuthError ─────────────────────────────────────

/**
 * Throws AuthError(401/403) unless role === "ADMIN" && email ∈ ADMIN_EMAILS && !banned && fresh.
 * Call as the FIRST line of every admin page / route / action (the proxy only sees a cookie).
 */
export async function requireAdmin(): Promise<AppUser> {
  return assertAdmin(await getSession(), serverEnv().ADMIN_EMAILS);
}

/**
 * docs/16 F3: the "newest two sessions" of a student, remembered per server instance for 60 s so
 * the frame / library APIs don't query the session collection on every request. A device signed
 * out by a newer sign-in loses access within a minute at most; a miss always re-checks the DB.
 */
const DEVICE_CHECK_TTL_MS = 60_000;
const allowedSessionCache = new Map<string, { ids: string[]; at: number }>();
function rememberAllowedSessions(userId: string, ids: string[]) {
  if (allowedSessionCache.size > 5000) allowedSessionCache.clear(); // bounded; a cold miss is just one query
  allowedSessionCache.set(userId, { ids, at: Date.now() });
}

/** Require a signed-in student/admin on a currently active (one of the newest two) student device. */
export async function requireLibraryUser(): Promise<{ user: AppUser; session: AppSession }> {
  const session = await getSession();
  const user = assertUser(session);
  if (user.role !== "STUDENT" && user.role !== "ADMIN") throw new AuthError(403, "forbidden");
  if (user.role === "STUDENT") {
    const current = String(session!.session.id);
    const hit = allowedSessionCache.get(user.id);
    let allowed = hit && Date.now() - hit.at < DEVICE_CHECK_TTL_MS ? hit.ids : null;
    if (!allowed || !allowed.includes(current)) {
      const conn = await connectDb();
      allowed = await activeSessionIds(conn.connection.db!.collection("session"), user.id);
      rememberAllowedSessions(user.id, allowed);
    }
    if (!allowed.includes(current)) throw new AuthError(401, "device_limit");
  }
  return { user, session: session! };
}

/**
 * Student pages behind sign-in (docs/14 R2): signed out → /[lang]/login?next=<path>, decided on the
 * server before anything renders (no flash of the list). `next` is our own path (+ validated query).
 */
export async function requireStudentPage(lang: string, next: string): Promise<AppSession> {
  const session = await getSession();
  if (!session || (session.user as AppUser).banned) redirect(`/${lang}/login?next=${encodeURIComponent(next)}`);
  return session;
}

/** Machine-readable reason in 401/403 bodies and logs (docs/16 F2). */
export type AuthReasonCode = "no_session" | "device_limit" | "stale" | "banned" | "forbidden";
export const authReasonCode = (err: AuthError): AuthReasonCode => (err.reason === "unauthenticated" ? "no_session" : err.reason);

/** Convert AuthError into a JSON response (route handlers); rethrow anything else. */
export function authErrorResponse(err: unknown): Response {
  if (err instanceof AuthError) {
    const reason = authReasonCode(err);
    if (reason !== "no_session") console.warn("auth: denied", err.status, reason);
    return Response.json(
      { error: err.status === 401 ? "Unauthorized" : "Forbidden", reason },
      { status: err.status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } },
    );
  }
  throw err;
}

// ── For admin pages / layouts: redirect to /admin/login or render 403 ───────────────────────

export async function requireAdminPage(next = "/admin"): Promise<AppUser> {
  try {
    return await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.status === 401) redirect(adminLoginPath(next, err.reason === "stale"));
      forbidden();
    }
    throw err;
  }
}
