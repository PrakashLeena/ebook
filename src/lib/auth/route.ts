import "server-only";

import { rateLimit, tooManyRequests } from "@/lib/security/ratelimit";

import { authErrorResponse, requireAdmin, type AppUser } from "./session";

type Handler<Ctx> = (request: Request, ctx: Ctx, admin: AppUser) => Promise<Response>;

/**
 * Wrap an /api/admin/* handler: requireAdmin() runs FIRST (401/403 as JSON), then the
 * admin-API rate limit (120/min per user), then the handler. Handlers still validate with Zod.
 */
export function withAdmin<Ctx = unknown>(handler: Handler<Ctx>) {
  return async (request: Request, ctx: Ctx): Promise<Response> => {
    let admin: AppUser;
    try {
      admin = await requireAdmin();
    } catch (err) {
      return authErrorResponse(err);
    }
    const limited = await rateLimit("adminApi", admin.id);
    if (!limited.ok) return tooManyRequests("en", limited.retryAfter);
    return handler(request, ctx, admin);
  };
}

export const notImplemented = () =>
  Response.json({ error: "Not implemented" }, { status: 501, headers: { "Cache-Control": "no-store" } });
