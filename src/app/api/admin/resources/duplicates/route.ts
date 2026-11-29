import { fail, handleAdminError, ok } from "@/lib/admin/http";
import { findDuplicates } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { duplicateQuerySchema } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?sha256=&medium= → resources with the same file in the same medium. */
export const GET = withAdmin(async (request) => {
  const q = duplicateQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!q.success) return fail(400, "Invalid query");
  try {
    return ok({ duplicates: await findDuplicates(q.data.sha256, q.data.medium) });
  } catch (err) {
    return handleAdminError(err);
  }
});
