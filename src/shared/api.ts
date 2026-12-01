import { z } from "zod";

import { LANGS, LEVELS } from "./i18n/locales";

const objectId = z.string().regex(/^[a-f\d]{24}$/i);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(200);

export const resourceListQuerySchema = z.object({ subjectId: objectId, medium: z.enum(LANGS), categoryId: objectId.optional() }).strict();
export const resourceDetailQuerySchema = z.object({ medium: z.enum(LANGS) }).strict();
export const resourceDetailParamsSchema = z.object({ slug }).strict();
export const hubParamsSchema = z.object({ level: z.enum(LEVELS) }).strict();
export const hubQuerySchema = z.object({ medium: z.enum(LANGS) }).strict();
