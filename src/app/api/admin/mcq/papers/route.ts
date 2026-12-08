import { mcqPaperOptions } from "@/lib/admin/mcq";
import { fail, handleAdminError, ok } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { mcqPapersQuerySchema } from "@/lib/validation/mcq.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?q= → A/L + O/L past papers an MCQ set can belong to (form dropdown). */
export const GET = withAdmin(async (request) => {
  const parsed = mcqPapersQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Invalid input");
  try {
    return ok({ papers: await mcqPaperOptions(parsed.data.q) });
  } catch (err) {
    return handleAdminError(err);
  }
});
