import { z } from "zod";

import { actorFrom, fail, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { elaborationPracticeStates, elaborationSourceHtml, hideElaborationPractice, saveMcqSet, showExistingElaborationPractice } from "@/lib/admin/mcq";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { objectId } from "@/lib/validation/common";
import { MCQ_DURATION, MCQ_IMAGES_MAX, MCQ_SOURCE_MAX, mcqUploadSchema } from "@/lib/validation/mcq.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Ctx = { params: Promise<{ id: string }> };
const noBody = mcqUploadSchema.pick({ format: true, source: true, images: true });
const bodySchema = z
  .object({
    enabled: z.boolean(),
    /** Present when the browser converted the elaboration HTML (required the first time, or to re-sync). */
    upload: noBody.optional(),
    durationSec: z.number().int().min(MCQ_DURATION.min).max(MCQ_DURATION.max).optional(),
    /** true = ignore an existing derived set and replace it from `upload`. */
    resync: z.boolean().default(false),
  })
  .strict();

/** GET: the elaboration's stored HTML (the admin's browser converts it) + whether a derived set exists. */
export const GET = withAdmin<Ctx>(async (_request, ctx) => {
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  try {
    const [html, states] = await Promise.all([elaborationSourceHtml(id.data), elaborationPracticeStates([id.data])]);
    return ok({ html, state: states.get(id.data) ?? null });
  } catch (err) {
    return handleAdminError(err);
  }
});

/**
 * POST { enabled, upload?, durationSec?, resync? }:
 *  - enabled false → hide the derived set in MCQ Practice (kept as a draft);
 *  - enabled true + existing set (and no resync) → show it again;
 *  - enabled true + upload → parse on the server (same rules as an MCQ upload), store and publish.
 * Never touches DownloadEvent / download counts.
 */
export const POST = withAdmin<Ctx>(async (request, ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const id = objectId.safeParse((await ctx.params).id);
  if (!id.success) return fail(404, "Not found");
  const input = await parseBody(request, bodySchema, MCQ_SOURCE_MAX + 5_000_000);
  if (input instanceof Response) return input;
  if (input.upload?.images && Object.keys(input.upload.images).length > MCQ_IMAGES_MAX) return fail(400, `at most ${MCQ_IMAGES_MAX} images`);
  const actor = actorFrom(request, admin.id);
  try {
    if (!input.enabled) return ok(await hideElaborationPractice(id.data, actor));
    if (!input.upload) {
      const shown = input.resync ? null : await showExistingElaborationPractice(id.data, actor);
      return ok(shown ?? { id: id.data, needsSource: true });
    }
    const saved = await saveMcqSet(
      { ...input.upload, paperId: id.data, durationSec: input.durationSec, dryRun: false, publish: true },
      actor,
      { elaboration: true },
    );
    return ok({ id: id.data, status: saved.status, questions: saved.questions, images: saved.images, warnings: saved.warnings });
  } catch (err) {
    return handleAdminError(err);
  }
});
