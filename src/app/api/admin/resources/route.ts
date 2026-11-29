import { actorFrom, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { createResource } from "@/lib/admin/resources";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { createResourceSchema } from "@/lib/validation/admin.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120; // server-side sha256 + page count of the uploaded PDF

/** POST: create one resource from a finished presigned upload (draft or published). */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, createResourceSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await createResource(input, actorFrom(request, admin.id)), 201);
  } catch (err) {
    return handleAdminError(err);
  }
});
