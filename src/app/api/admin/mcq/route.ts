import { buildDraft, draftPreview, listMcqSets, saveMcqSet } from "@/lib/admin/mcq";
import { actorFrom, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { MCQ_SOURCE_MAX, mcqUploadSchema } from "@/lib/validation/mcq.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** GET: every MCQ set (admin list). */
export const GET = withAdmin(async () => {
  try {
    return ok({ sets: await listMcqSets() });
  } catch (err) {
    return handleAdminError(err);
  }
});

/**
 * POST { format, source, images?, paperId, durationSec?, dryRun, publish } (docs/18 S5).
 * dryRun → the parsed preview (questions, answers, warnings, errors with lines); otherwise the
 * server parses again and saves (images → R2), so nothing the browser computed is trusted.
 */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  // Source (≤ 3 MB) + images (≤ ~4 MB as base64) + JSON overhead; Vercel's own cap is 4.5 MB.
  const input = await parseBody(request, mcqUploadSchema, MCQ_SOURCE_MAX + 5_000_000);
  if (input instanceof Response) return input;
  try {
    if (input.dryRun) return ok({ preview: draftPreview(buildDraft(input)) });
    return ok(await saveMcqSet(input, actorFrom(request, admin.id)));
  } catch (err) {
    return handleAdminError(err);
  }
});
