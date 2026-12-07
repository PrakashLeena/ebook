import "server-only";

import type { AppUser } from "@/lib/auth/session";
import type { Catalog } from "@/lib/db/queries/catalog";
import type { ResourceItem } from "@/lib/db/queries/resources";
import { profileView, type ProfileView } from "@/lib/library/profile";

import { type ElabAccess, elabAccess } from "./access";
import { splitSections } from "./section";

export type ElabSectionData = { elaborations: ResourceItem[]; papers: ResourceItem[]; access: ElabAccess; profile: ProfileView };

/**
 * docs/16 F3: everything the signed-in Elaborations section needs, in as few sequential DB round
 * trips as possible. The public list (`resources`, cached per subject + medium) is started by the
 * caller *before* the session check; the per-student state (open / saved / progress) and the
 * profile card then load in parallel. Logs a timing line when it is slow (Vercel logs).
 */
export async function loadElabSection(
  route: string,
  user: AppUser,
  catalog: Catalog,
  resources: Promise<ResourceItem[]>,
  filter: (r: ResourceItem) => boolean = () => true,
): Promise<ElabSectionData> {
  const t0 = performance.now();
  const [split, profile] = await Promise.all([
    resources.then(async (all) => {
      const s = splitSections(catalog, all.filter(filter));
      const t1 = performance.now();
      const access = await elabAccess(user.id, s.elaborations);
      return { ...s, access, listMs: t1 - t0, accessMs: performance.now() - t1 };
    }),
    profileView(user).then((p) => ({ p, ms: performance.now() - t0 })),
  ]);
  const total = performance.now() - t0;
  if (total > 400)
    console.info(`timing ${route}: data ${Math.round(total)}ms (list ${Math.round(split.listMs)}, access ${Math.round(split.accessMs)}, profile ${Math.round(profile.ms)})`);
  return { elaborations: split.elaborations, papers: split.papers, access: split.access, profile: profile.p };
}
