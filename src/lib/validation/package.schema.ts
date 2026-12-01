import { z } from "zod";

import { LANGS, STREAMS } from "@/shared/i18n/locales";

import { objectId, year } from "./common";

/** docs/04-downloads.md §4 limits. */
export const PACKAGE_LIMITS = {
  maxYearSpan: 15,
  maxFiles: 150,
  maxBytes: 600 * 1024 * 1024,
  maxSubjects: 6,
} as const;

const turnstileToken = z.string().min(10).max(2048);

const rangeRequest = z
  .object({
    kind: z.literal("range"),
    subjectId: objectId,
    medium: z.enum(LANGS),
    categoryId: objectId,
    fromYear: year,
    toYear: year,
    turnstileToken,
  })
  .strict();

const packageRequest = z
  .object({
    kind: z.literal("package"),
    level: z.enum(["al", "ol"]),
    stream: z.enum(STREAMS).optional(),
    subjectIds: z.array(objectId).min(1).max(PACKAGE_LIMITS.maxSubjects),
    medium: z.enum(LANGS),
    mode: z.enum(["single", "range"]),
    year: year.optional(),
    fromYear: year.optional(),
    toYear: year.optional(),
    categoryId: objectId.optional(), // default: past-papers
    turnstileToken,
  })
  .strict();

export type PackageRequest = z.infer<typeof rangeRequest> | z.infer<typeof packageRequest>;

/** Inclusive year bounds of a request, or null when the years are missing/invalid. */
export function yearBounds(req: PackageRequest): { from: number; to: number } | null {
  if (req.kind === "range") return req.fromYear <= req.toYear ? { from: req.fromYear, to: req.toYear } : null;
  if (req.mode === "single") return req.year != null ? { from: req.year, to: req.year } : null;
  if (req.fromYear == null || req.toYear == null || req.fromYear > req.toYear) return null;
  return { from: req.fromYear, to: req.toYear };
}

export const packageRequestSchema = z.discriminatedUnion("kind", [rangeRequest, packageRequest]).superRefine((req, ctx) => {
  const bounds = yearBounds(req);
  if (!bounds) {
    ctx.addIssue({ code: "custom", message: "invalid years", path: ["fromYear"] });
    return;
  }
  if (bounds.to - bounds.from > PACKAGE_LIMITS.maxYearSpan) {
    ctx.addIssue({ code: "custom", message: `at most ${PACKAGE_LIMITS.maxYearSpan} years`, path: ["toYear"] });
  }
  if (req.kind === "package" && new Set(req.subjectIds).size !== req.subjectIds.length) {
    ctx.addIssue({ code: "custom", message: "duplicate subjects", path: ["subjectIds"] });
  }
  if (req.kind === "package" && req.level === "al" && !req.stream) {
    ctx.addIssue({ code: "custom", message: "A/L packages need a stream", path: ["stream"] });
  }
});

/** Enforce file-count and total-size limits on the resolved free files. */
export function checkPackageLimits(files: { sizeBytes: number }[]): { ok: true } | { ok: false; reason: "too-many" | "too-large" } {
  if (files.length > PACKAGE_LIMITS.maxFiles) return { ok: false, reason: "too-many" };
  const total = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  if (total > PACKAGE_LIMITS.maxBytes) return { ok: false, reason: "too-large" };
  return { ok: true };
}
