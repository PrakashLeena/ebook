import { createElaboration } from "@/lib/admin/elaborations";
import { actorFrom, handleAdminError, ok, parseBody } from "@/lib/admin/http";
import { withAdmin } from "@/lib/auth/route";
import { rejectCrossSite } from "@/lib/security/origin";
import { createElaborationSchema } from "@/lib/validation/elaboration.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Finalize hashes the audio (≤ 200 MB) server-side once. */
export const maxDuration = 300;

/** POST: create an HTML elaboration (notes, or animation + audio) from uploads in uploads/tmp/ (docs/15 P1). */
export const POST = withAdmin(async (request, _ctx, admin) => {
  const crossSite = rejectCrossSite(request);
  if (crossSite) return crossSite;
  const input = await parseBody(request, createElaborationSchema);
  if (input instanceof Response) return input;
  try {
    return ok(await createElaboration(input, actorFrom(request, admin.id)), 201);
  } catch (err) {
    return handleAdminError(err);
  }
});
