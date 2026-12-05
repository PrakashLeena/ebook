import { authErrorResponse, requireLibraryUser } from "@/lib/auth/session";
import { listSaved } from "@/lib/library/saved";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

/** GET /api/saved — the student's saved items they can still open, newest first (docs/13 B5). */
export async function GET() {
  try {
    const { user } = await requireLibraryUser();
    return Response.json({ items: await listSaved(user.id) }, { headers: HEADERS });
  } catch (error) {
    return authErrorResponse(error);
  }
}
