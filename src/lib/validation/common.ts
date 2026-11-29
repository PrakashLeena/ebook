import { z } from "zod";

/** Shared Zod pieces (docs/06-security.md §3). */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "invalid id").transform((s) => s.toLowerCase());
export const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);
export const year = z.number().int().min(1990).max(2100);
export const sha256Hex = z.string().regex(/^[a-f0-9]{64}$/i).transform((s) => s.toLowerCase());
