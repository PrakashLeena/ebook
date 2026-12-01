import { notFound } from "next/navigation";

import { GRADES, isLang, isStream, type Grade, type Lang, type Stream } from "@/shared/i18n/locales";

/** Validate route params; anything unexpected is a 404 (never passed to a query as-is). */
export function langParam(value: string): Lang {
  if (!isLang(value)) notFound();
  return value;
}

export function streamParam(value: string): Stream {
  if (!isStream(value)) notFound();
  return value;
}

export function gradeParam(value: string): Grade {
  const n = /^\d{1,2}$/.test(value) ? Number(value) : NaN;
  const grade = GRADES.find((g) => g === n);
  if (grade == null) notFound();
  return grade;
}

/** Subject slugs are lowercase kebab-case ASCII. */
export function slugParam(value: string): string {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 80) notFound();
  return value;
}

/** Optional catch-all: at most one category segment. */
export function categoryParam(value: string[] | undefined): string | undefined {
  if (!value || value.length === 0) return undefined;
  if (value.length > 1) notFound();
  return slugParam(value[0]);
}

/** Resource slugs (docs/09 §B2) are longer than subject slugs: up to 200 chars. */
export function resourceSlugParam(value: string): string {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || value.length > 200) notFound();
  return value;
}
