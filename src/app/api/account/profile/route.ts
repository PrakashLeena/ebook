import { z } from "zod";
import { Types } from "mongoose";

import { requireLibraryUser, authErrorResponse } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";
import { LANGS, LEVELS, STREAMS } from "@/shared/i18n/locales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  preferredLang: z.enum(["en", "si", "ta"]),
  grade: z.number().int().min(6).max(13).nullable(),
  phone: z.string().trim().max(20).regex(/^\+?\d{9,15}$/).optional(),
  // Sign up (docs/13 B4): medium, level and (A/L) stream.
  preferredMedium: z.enum(LANGS).optional(),
  level: z.enum(LEVELS).optional(),
  stream: z.enum(STREAMS).nullable().optional(),
}).strict();

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    const input = profileSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return Response.json({ error: "Invalid profile" }, { status: 400 });
    const conn = await connectDb();
    const { name, preferredLang, grade, phone, preferredMedium, level, stream } = input.data;
    await conn.connection.db!.collection("user").updateOne(
      { _id: user.id as unknown as Types.ObjectId },
      {
        $set: {
          name,
          preferredLang,
          ...(grade === null ? { grade: null } : { grade }),
          ...(phone ? { phone } : {}),
          ...(preferredMedium ? { preferredMedium } : {}),
          ...(level ? { level } : {}),
          ...(stream !== undefined ? { stream } : {}),
        },
      },
    );
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return authErrorResponse(error);
  }
}
