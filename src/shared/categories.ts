/**
 * Category pricing rules (docs/13 B1, B2). Category slugs are stable forever (they are URLs),
 * so the rules key on the slug — one source of truth for the model, the admin API and the forms.
 */

/** Paper categories: always free (marking schemes / answers are parts of a paper). */
export const ALWAYS_FREE_CATEGORY_SLUGS = [
  "past-papers",
  "model-papers",
  "provincial-papers",
  "school-papers",
  "fwc-papers",
  "university-papers",
  "term-papers",
] as const;

export function isAlwaysFreeCategory(slug: string | null | undefined): boolean {
  return slug != null && (ALWAYS_FREE_CATEGORY_SLUGS as readonly string[]).includes(slug);
}

/** Elaborations (docs/13 B2, docs/14 R1/R2): paid by default, always in the private bucket (free
 *  ones too — they need sign-in), never downloadable from the public CDN. */
export const ELABORATIONS = "elaborations";
/** Default price of a new elaboration (Rs 500) — used by the single and the bulk upload. */
export const DEFAULT_ELAB_PRICE_CENTS = 50_000;
export const isElaborations = (slug: string | null | undefined) => slug === ELABORATIONS;

/** Shown when someone tries to make a paper paid. */
export const ALWAYS_FREE_MESSAGE = "Past papers (and model, provincial, school, FWC, university and term papers) are always free";
