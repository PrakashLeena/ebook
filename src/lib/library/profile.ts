import "server-only";

import { connectDb } from "@/lib/db/connect";
import { SavedItem } from "@/lib/db/models";
import type { AppUser } from "@/lib/auth/session";

import { ownedLibrary } from "./owned";

/** What the header menu and the right profile card show (docs/13 B5). Never role / ban flags. */
export type ProfileView = {
  name: string;
  email: string;
  image?: string;
  preferredMedium?: string;
  level?: string;
  grade?: number;
  stream?: string;
  counts: { owned: number; saved: number };
};

export async function profileView(user: AppUser): Promise<ProfileView> {
  await connectDb();
  const [{ resources }, saved] = await Promise.all([ownedLibrary(user.id), SavedItem.countDocuments({ userId: user.id })]);
  return profileWithCounts(user, { owned: resources.length, saved });
}

/** The profile card from counts the caller already has (GET /api/me loads owned + saved once). */
export function profileWithCounts(user: AppUser, counts: ProfileView["counts"]): ProfileView {
  const u = user as AppUser & { preferredMedium?: string | null; level?: string | null; grade?: number | null; stream?: string | null };
  return {
    name: u.name ?? "",
    email: u.email,
    ...(u.image ? { image: u.image } : {}),
    ...(u.preferredMedium ? { preferredMedium: u.preferredMedium } : {}),
    ...(u.level ? { level: u.level } : {}),
    ...(u.grade != null ? { grade: u.grade } : {}),
    ...(u.stream ? { stream: u.stream } : {}),
    counts,
  };
}
