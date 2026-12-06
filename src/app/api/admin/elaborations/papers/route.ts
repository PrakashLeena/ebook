import { relatedPaperOptions } from "@/lib/admin/elaborations";
import { fail, handleAdminError, ok } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { relatedPapersQuerySchema } from "@/lib/validation/elaboration.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?subjectId&medium[&year] → past papers an elaboration can explain (form dropdown). */
export const GET = withAdmin(async (request) => {
  const parsed = relatedPapersQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Invalid input");
  try {
    return ok({ papers: await relatedPaperOptions(parsed.data) });
  } catch (err) {
    return handleAdminError(err);
  }
});
