import "server-only";

import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";

import type { Lang } from "@/lib/i18n/locales";

import { getAuth, type Auth } from "./auth";
import { safeNextPath } from "./redirect";

export type AppSession = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type AppUser = AppSession["user"] & { role?: string | null; banned?: boolean | null };

/** Admin sessions must be younger than this (docs/06-security.md §1) — else re-authenticate. */
export const ADMIN_FRESH_MS = 12 * 60 * 60 * 1000;

export class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403,
    public readonly reason: "unauthenticated" | "stale" | "banned" | "forbidden",
  ) {
    super(reason);
    this.name = "AuthError";
  }
}

/** Current session (cookie → DB), deduped per request. */
export const getSession = cache(async (): Promise<AppSession | null> => {
  return getAuth().api.getSession({ headers: await headers() });
});

// ── Pure checks (unit-tested) ───────────────────────────────────────────────────────────────

export function assertUser(session: AppSession | null): AppUser {
  if (!session) throw new AuthError(401, "unauthenticated");
  const user = session.user as AppUser;
  if (user.banned) throw new AuthError(403, "banned");
  return user;
}

/** ADMIN role, not banned, and logged in within the last 12 h. */
export function assertAdmin(session: AppSession | null, now: number = Date.now()): AppUser {
  const user = assertUser(session);
  if (user.role !== "ADMIN") throw new AuthError(403, "forbidden");
  const loggedInAt = new Date(session!.session.createdAt).getTime();
  if (!Number.isFinite(loggedInAt) || now - loggedInAt > ADMIN_FRESH_MS) throw new AuthError(401, "stale");
  return user;
}

// ── For route handlers / Server Actions: throw AuthError ─────────────────────────────────────

/** Throws AuthError(401) if not logged in, 403 if banned. */
export async function requireUser(): Promise<AppUser> {
  return assertUser(await getSession());
}

/** Throws AuthError(401/403) unless role === "ADMIN" && !banned && fresh. Call as the FIRST line. */
export async function requireAdmin(): Promise<AppUser> {
  return assertAdmin(await getSession());
}

/** Convert AuthError into a JSON response (route handlers); rethrow anything else. */
export function authErrorResponse(err: unknown): Response {
  if (err instanceof AuthError) {
    return Response.json(
      { error: err.status === 401 ? "Unauthorized" : "Forbidden" },
      { status: err.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  throw err;
}

// ── For pages / layouts: redirect to login or render 403 ─────────────────────────────────────

const loginUrl = (lang: Lang, next: string, reauth = false) =>
  `/${lang}/login?next=${encodeURIComponent(safeNextPath(next, `/${lang}`))}${reauth ? "&reauth=1" : ""}`;

export async function requireUserPage(lang: Lang, next: string): Promise<AppUser> {
  try {
    return await requireUser();
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.status === 401) redirect(loginUrl(lang, next));
      forbidden();
    }
    throw err;
  }
}

export async function requireAdminPage(next = "/admin"): Promise<AppUser> {
  try {
    return await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.status === 401) redirect(loginUrl("en", next, err.reason === "stale"));
      forbidden();
    }
    throw err;
  }
}
