import { createHash } from "node:crypto";
import { z } from "zod";

import { AuthError, authReasonCode, requireAdmin, requireLibraryUser } from "@/lib/auth/session";
import {
  audioTtlSec,
  buildFrameHtml,
  colomboDate,
  FRAME_ERROR_STATUS,
  FRAME_VIEWS,
  type FrameErrorReason,
  frameErrorHeaders,
  frameErrorHtml,
  frameHeaders,
  pickView,
} from "@/lib/elaborations/frame";
import { frameItem } from "@/lib/elaborations/serve";
import { openableIds } from "@/lib/library/owned";
import { getObjectBytes } from "@/lib/r2/objects";
import { presignGet } from "@/lib/r2/presign";
import { clientIp, hashIp } from "@/lib/security/ip";
import { rateLimit } from "@/lib/security/ratelimit";
import { objectId } from "@/lib/validation/common";
import { LANGS, type Lang } from "@/shared/i18n/locales";
import { t, type UiKey } from "@/shared/i18n/ui";
import { elaborationViewerUrl } from "@/shared/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  view: z.enum(FRAME_VIEWS).catch("auto"),
  t: z.coerce.number().int().min(0).max(24 * 3600).catch(0),
  lang: z.enum(LANGS).catch("en"),
});

const MESSAGE: Record<FrameErrorReason, UiKey> = {
  no_session: "elabErrNoSession",
  device_limit: "elabErrDeviceLimit",
  not_owned: "elabErrNotOwned",
  not_found: "elabErrNotFound",
  rate_limited: "elabErrRateLimited",
  forbidden: "elabErrForbidden",
};

/**
 * docs/16 F2: a styled, localized page instead of raw JSON, with the one useful action —
 * sign in again (top window, back to the viewer), buy (the viewer redirects to the teaser where
 * Buy is), or try again (reload this frame). The reason is also in a header for logs / tests.
 */
function fail(reason: FrameErrorReason, ctx: { lang: Lang; id?: string; frameUrl: string }, extra: Record<string, string> = {}) {
  const viewer = ctx.id ? elaborationViewerUrl(ctx.lang, ctx.id) : `/${ctx.lang}`;
  const action =
    reason === "no_session" || reason === "device_limit"
      ? { label: t(ctx.lang, "elabSignInAgain"), href: `/${ctx.lang}/login?next=${encodeURIComponent(viewer)}`, top: true }
      : reason === "not_owned"
        ? { label: t(ctx.lang, "buy"), href: viewer, top: true }
        : reason === "rate_limited"
          ? { label: t(ctx.lang, "tryAgain"), href: ctx.frameUrl, top: false }
          : undefined;
  if (reason !== "no_session") console.warn("elab frame: denied", FRAME_ERROR_STATUS[reason], reason);
  const body = frameErrorHtml({ lang: ctx.lang, reason, text: { message: t(ctx.lang, MESSAGE[reason]), action: action?.label }, href: action?.href, top: action?.top });
  return new Response(body, { status: FRAME_ERROR_STATUS[reason], headers: { ...frameErrorHeaders(), "X-Elab-Reason": reason, ...extra } });
}

/**
 * GET /api/elaborations/[id]/frame?view=auto|pc|mobile&t=<sec> (docs/13 C3, docs/15 P1.4):
 * session (device limit) → access (free elaboration, or owned) → rate limit → the stored HTML with
 * a presigned audio URL (TTL = duration + 20 min), watermark and copy/print blocking injected.
 * A fresh admin may preview any non-archived item (drafts too).
 */
export async function GET(request: Request, ctx: RouteContext<"/api/elaborations/[id]/frame">) {
  const url = new URL(request.url);
  const q = querySchema.parse({
    view: url.searchParams.get("view") ?? undefined,
    t: url.searchParams.get("t") ?? undefined,
    lang: url.searchParams.get("lang") ?? undefined,
  });
  const id = objectId.safeParse((await ctx.params).id);
  const errCtx = { lang: q.lang, id: id.success ? id.data : undefined, frameUrl: `${url.pathname}${url.search}` };
  try {
    if (!id.success) return fail("not_found", errCtx);

    const { user } = await requireLibraryUser();
    const preview = user.role === "ADMIN" && (await requireAdmin().then(() => true, () => false));

    const item = await frameItem(id.data, { preview });
    if (!item) return fail("not_found", errCtx);
    if (!preview && !(await openableIds(user.id, [id.data])).has(id.data)) return fail("not_owned", errCtx);

    const ipHash = hashIp(clientIp(request.headers));
    const userHash = createHash("sha256").update(user.id).digest("hex");
    const limited = await Promise.all([rateLimit("elabFrameUser", userHash), rateLimit("elabFrameIp", ipHash)]);
    const blocked = limited.find((r) => !r.ok);
    if (blocked && !blocked.ok) return fail("rate_limited", errCtx, { "Retry-After": String(blocked.retryAfter) });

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
    if (!(err instanceof AuthError)) throw err;
    const code = authReasonCode(err);
    return fail(code === "no_session" || code === "device_limit" ? code : code === "stale" ? "no_session" : "forbidden", errCtx);
  }
}
