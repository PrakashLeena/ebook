import { AuthError, requireLibraryUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { ownedLibrary } from "@/lib/library/owned";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

/**
 * GET /api/me/owned — resource ids the visitor can open in their Library, for "Open in Library"
 * on store / book pages. Always 200 (no console error for anonymous visitors):
 *   { signedIn: false, ids: [] }  anonymous, or no active student/admin session on this device
 *   { signedIn: true,  ids: [...] }
 * Same ownership rules as GET /api/library (which keeps its 401 for the mobile app).
 */
export async function GET() {
  let userId: string;
  try {
    userId = (await requireLibraryUser()).user.id;
  } catch (error) {
    if (error instanceof AuthError) return Response.json({ signedIn: false, ids: [] }, { headers: HEADERS });
    throw error;
  }
  await connectDb();
  const { resources } = await ownedLibrary(userId);
  return Response.json({ signedIn: true, ids: resources.map((r) => String(r._id)) }, { headers: HEADERS });
}
