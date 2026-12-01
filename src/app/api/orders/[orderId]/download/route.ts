export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Retired: paid PDFs are no longer downloadable and all legacy links return Gone. */
export async function GET() {
  return Response.json({ error: "Paid downloads are no longer available. Open your Library." }, {
    status: 410,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}

export async function POST() {
  return GET();
}
