export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Retired with guest download links. */
export async function GET() {
  return Response.json({ error: "Guest download links are no longer available." }, {
    status: 410,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function POST() {
  return GET();
}
