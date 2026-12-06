import { createHash } from "node:crypto";
import { z } from "zod";

import { authErrorResponse, requireAdmin, requireLibraryUser } from "@/lib/auth/session";
import { audioTtlSec, buildFrameHtml, colomboDate, FRAME_VIEWS, frameHeaders, pickView } from "@/lib/elaborations/frame";
import { frameItem } from "@/lib/elaborations/serve";
import { openableIds } from "@/lib/library/owned";
import { getObjectBytes } from "@/lib/r2/objects";
import { presignGet } from "@/lib/r2/presign";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" };
const fail = (status: number, error: string, extra: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { ...NO_STORE, ...extra } });

const querySchema = z.object({
  view: z.enum(FRAME_VIEWS).catch("auto"),
  t: z.coerce.number().int().min(0).max(24 * 3600).catch(0),
});

/**
 * GET /api/elaborations/[id]/frame?view=auto|pc|mobile&t=<sec> (docs/13 C3, docs/15 P1.4):
 * session (device limit) → access (free elaboration, or owned) → rate limit → the stored HTML with
 * a presigned audio URL (TTL = duration + 20 min), watermark and copy/print blocking injected.
 * A fresh admin may preview any non-archived item (drafts too).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/elaborations/[id]/frame">) {
  try {
    const id = objectId.safeParse((await ctx.params).id);
    if (!id.success) return fail(404, "Not found");
    const url = new URL(request.url);
    const q = querySchema.parse({ view: url.searchParams.get("view") ?? undefined, t: url.searchParams.get("t") ?? undefined });

    const { user } = await requireLibraryUser();
    const preview = user.role === "ADMIN" && (await requireAdmin().then(() => true, () => false));

    const item = await frameItem(id.data, { preview });
    if (!item) return fail(404, "Not found");
    if (!preview && !(await openableIds(user.id, [id.data])).has(id.data)) return fail(403, "Forbidden");

    const ipHash = hashIp(clientIp(request.headers));
    const userHash = createHash("sha256").update(user.id).digest("hex");
    const limited = await Promise.all([rateLimit("elabFrameUser", userHash), rateLimit("elabFrameIp", ipHash)]);
    const blocked = limited.find((r) => !r.ok);
    if (blocked && !blocked.ok) return fail(429, "Too many requests", { "Retry-After": String(blocked.retryAfter) });

    const view = pickView(q.view, Boolean(item.mobileKey), request.headers.get("user-agent"));
    const key = view === "mobile" && item.mobileKey ? item.mobileKey : item.r2Key;
    const html = new TextDecoder().decode(await getObjectBytes("private", key));
    const audioUrl =
      item.format === "html-video" && item.audioKey
        ? await presignGet("private", item.audioKey, { ttlSeconds: audioTtlSec(item.durationSec), contentType: item.audioMime })
        : undefined;

    const body = buildFrameHtml(html, {
      audioUrl,
      startSec: item.format === "html-video" ? q.t : 0,
      watermark: { name: user.name ?? "", email: user.email ?? "", date: colomboDate(new Date()) },
    });
    return new Response(body, { status: 200, headers: frameHeaders(audioUrl ? new URL(audioUrl).origin : undefined) });
  } catch (err) {
    return authErrorResponse(err);
  }
}
