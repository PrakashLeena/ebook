import { z } from "zod";

import { accountResponseSchema } from "@/shared/account";
import { LANGS, LEVELS, isLang, isLevel } from "@/shared/i18n/locales";
import { authId, authRef } from "@/lib/auth/ids";
import { authErrorResponse, requireLibraryUser, type AppUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/connect";
import { Entitlement, McqAttempt, Order } from "@/lib/db/models";
import { rejectCrossSiteOrBearer } from "@/lib/security/origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

const gradeInput = z.union([
  z.number().int().min(6).max(13),
  z.string().regex(/^(6|7|8|9|10|11|12|13)$/).transform(Number),
  z.null(),
]);
const profileSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  preferredLang: z.enum(LANGS).optional(),
  preferredMedium: z.enum(LANGS).optional(),
  level: z.enum(LEVELS).optional(),
  grade: gradeInput.optional(),
  phone: z.string().trim().max(20).regex(/^\+?\d{9,15}$/).optional(),
}).strict().refine((value) => Object.values(value).some((item) => item !== undefined), "At least one profile field is required");

type AccountUser = AppUser & {
  preferredLang?: string | null;
  preferredMedium?: string | null;
  level?: string | null;
  grade?: number | null;
  phone?: string | null;
};

async function accountResponse(user: AccountUser, currentSessionId: string, currentCreatedAt: Date | string) {
  const conn = await connectDb();
  const sessions = await conn.connection.db!
    .collection("session")
    .find({ userId: authRef(user.id), expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(2)
    .project<{ _id: unknown; createdAt?: Date | string; userAgent?: string }>({ _id: 1, createdAt: 1, userAgent: 1 })
    .toArray();
  const fallbackLang = isLang(user.preferredLang) ? user.preferredLang : "en";
  const medium = isLang(user.preferredMedium) ? user.preferredMedium : fallbackLang;
  const grade = typeof user.grade === "number" && Number.isInteger(user.grade) && user.grade >= 6 && user.grade <= 10
    ? user.grade
    : undefined;
  const level = isLevel(user.level) ? user.level : typeof user.grade === "number" && user.grade >= 11 ? "al" : undefined;
  const profile = {
    id: user.id,
    name: user.name,
    email: user.email,
    preferredLang: fallbackLang,
    preferredMedium: medium,
    ...(level ? { level } : {}),
    ...(grade !== undefined ? { grade } : {}),
    ...(typeof user.phone === "string" ? { phone: user.phone } : {}),
  };
  const normalizedSessions = sessions.map((item) => {
    const rawCreatedAt = item.createdAt ?? (String(item._id) === currentSessionId ? currentCreatedAt : new Date(0));
    const date = rawCreatedAt instanceof Date ? rawCreatedAt : new Date(rawCreatedAt);
    return {
      id: String(item._id),
      createdAt: Number.isFinite(date.getTime()) ? date.toISOString() : new Date(0).toISOString(),
      userAgent: item.userAgent ?? "Unknown device",
      current: String(item._id) === currentSessionId,
    };
  });
  return accountResponseSchema.parse({ profile, sessions: normalizedSessions });
}

export async function GET() {
  try {
    const { user, session } = await requireLibraryUser();
    if (user.role !== "STUDENT") return Response.json({ error: "Student account required" }, { status: 403, headers: NO_INDEX });
    const body = await accountResponse(user, String(session.session.id), session.session.createdAt);
    return Response.json(body, { headers: { ...NO_INDEX, "Cache-Control": "private, no-store" } });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user, session } = await requireLibraryUser();
    if (user.role !== "STUDENT") return Response.json({ error: "Student account required" }, { status: 403, headers: NO_INDEX });
    const input = profileSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return Response.json({ error: "Invalid profile" }, { status: 400, headers: NO_INDEX });

    const conn = await connectDb();
    const { name, preferredLang, preferredMedium, level, grade, phone } = input.data;
    const update: Record<string, unknown> = {};
    const unset: Record<string, ""> = {};
    if (name !== undefined) update.name = name;
    const medium = preferredMedium ?? preferredLang;
    if (medium !== undefined) {
      update.preferredLang = medium;
      update.preferredMedium = medium;
    }
    if (level !== undefined) update.level = level;
    if (grade === null) unset.grade = "";
    else if (grade !== undefined) update.grade = grade;
    if (phone !== undefined) update.phone = phone;
    await conn.connection.db!.collection("user").updateOne(
      { _id: authId(user.id) },
      { ...(Object.keys(update).length ? { $set: update } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    );

    const updatedUser = { ...user, ...update } as AccountUser;
    if (unset.grade !== undefined) delete updatedUser.grade;
    const body = await accountResponse(updatedUser, String(session.session.id), session.session.createdAt);
    return Response.json(body, { headers: { ...NO_INDEX, "Cache-Control": "private, no-store" } });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const crossSite = rejectCrossSiteOrBearer(request);
  if (crossSite) return crossSite;
  try {
    const { user } = await requireLibraryUser();
    if (user.role !== "STUDENT") return Response.json({ error: "Student account required" }, { status: 403, headers: NO_INDEX });
    const conn = await connectDb();
    await conn.connection.db!.collection("session").deleteMany({ userId: authRef(user.id) });
    await conn.connection.db!.collection("account").deleteMany({ userId: authRef(user.id) });
    await conn.connection.db!.collection("user").deleteOne({ _id: authId(user.id) });
    await Order.updateMany({ userId: user.id }, { $unset: { userId: 1 } });
    await Entitlement.updateMany({ userId: user.id }, { $unset: { userId: 1 } });
    await McqAttempt.deleteMany({ userId: user.id }); // practice history is personal data (docs/18 S5)
    return Response.json({ ok: true }, { headers: NO_INDEX });
  } catch (error) {
    return authErrorResponse(error);
  }
}
