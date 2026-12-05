import { AuthError, requireLibraryUser } from "@/lib/auth/session";
import { profileView } from "@/lib/library/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } as const;

/**
 * GET /api/me — the header profile island (docs/13 B5). Always 200 so anonymous visitors get no
 * console error and public pages stay ISR-cached: { signedIn: false } or { signedIn: true, profile }.
 */
export async function GET() {
  try {
    const { user } = await requireLibraryUser();
    return Response.json({ signedIn: true, profile: await profileView(user) }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof AuthError) return Response.json({ signedIn: false }, { headers: HEADERS });
    throw error;
  }
}
