import "server-only";

import type { z } from "zod";

import { clientIp, hashIp } from "@/lib/security/ip";

import { AdminError, type Actor } from "./resources";

const noStore = { "Cache-Control": "no-store" };

export const ok = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
export const fail = (status: number, error: string, details?: unknown) =>
  Response.json({ error, ...(details ? { details } : {}) }, { status, headers: noStore });

/** Parse a JSON body (size-capped) with a Zod schema → data, or a 400/413 Response. */
export async function parseBody<S extends z.ZodType>(request: Request, schema: S, maxBytes = 64 * 1024): Promise<z.infer<S> | Response> {
  const raw = await request.text();
  if (raw.length > maxBytes) return fail(413, "Request too large");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return fail(
      400,
      "Invalid input",
      parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return parsed.data;
}

export const actorFrom = (request: Request, userId: string): Actor => ({
  id: userId,
  ipHash: hashIp(clientIp(request.headers)),
  ua: request.headers.get("user-agent"),
});

/** AdminError → its status + message; anything else is logged and becomes a generic 500. */
export function handleAdminError(err: unknown): Response {
  if (err instanceof AdminError) return fail(err.status, err.message);
  console.error("admin action failed", err instanceof Error ? err.message : err);
  return fail(500, "Something went wrong");
}
