import { z } from "zod";

import {
  LANGS,
  LEVELS,
  SOURCE_TYPES,
  STREAMS,
  SUBJECT_GROUPS,
  type Grade,
  type L3,
  type Lang,
  type Level,
  type SourceType,
  type Stream,
  type SubjectGroup,
  isGrade,
} from "./i18n/locales";

const l3Schema = z.object({ ta: z.string(), en: z.string(), si: z.string() }).strict();
const optionalL3Schema = l3Schema.partial().strict();
const gradeSchema = z.custom<Grade>((value): value is Grade => isGrade(value));

export type CatalogSubject = {
  id: string;
  slug: string;
  level: Level;
  names: L3;
  shortNames?: Partial<L3>;
  streams: Stream[];
  primaryStream?: Stream;
  grades: Grade[];
  mediums: Lang[];
  group?: SubjectGroup;
  icon?: string;
  order: number;
};

export type CatalogCategory = {
  id: string;
  slug: string;
  names: L3;
  singular: L3;
  levels: Level[];
  streams: Stream[];
  subjectIds: string[];
  isDefault: boolean;
  supportsYearRange: boolean;
  order: number;
};

export type CatalogSource = {
  id: string;
  slug: string;
  type: SourceType;
  names: L3;
  shortNames?: Partial<L3>;
  showAsGradeChip: boolean;
  order: number;
};

export type CatalogPreset = {
  id: string;
  slug: string;
  names: L3;
  level: Level;
  stream?: Stream;
  subjectIds: string[];
  order: number;
};

export type Catalog = {
  subjects: CatalogSubject[];
  categories: CatalogCategory[];
  sources: CatalogSource[];
  presets: CatalogPreset[];
};

const subjectSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    level: z.enum(LEVELS),
    names: l3Schema,
    shortNames: optionalL3Schema.optional(),
    streams: z.array(z.enum(STREAMS)),
    primaryStream: z.enum(STREAMS).optional(),
    grades: z.array(gradeSchema),
    mediums: z.array(z.enum(LANGS)),
    group: z.enum(SUBJECT_GROUPS).optional(),
    icon: z.string().optional(),
    order: z.number().int(),
  })
  .strict();

const categorySchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    names: l3Schema,
    singular: l3Schema,
    levels: z.array(z.enum(LEVELS)),
    streams: z.array(z.enum(STREAMS)),
    subjectIds: z.array(z.string()),
    isDefault: z.boolean(),
    supportsYearRange: z.boolean(),
    order: z.number().int(),
  })
  .strict();

const sourceSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    type: z.enum(SOURCE_TYPES),
    names: l3Schema,
    shortNames: optionalL3Schema.optional(),
    showAsGradeChip: z.boolean(),
    order: z.number().int(),
  })
  .strict();

const presetSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    names: l3Schema,
    level: z.enum(LEVELS),
    stream: z.enum(STREAMS).optional(),
    subjectIds: z.array(z.string()),
    order: z.number().int(),
  })
  .strict();

export const catalogSchema = z
  .object({
    subjects: z.array(subjectSchema),
    categories: z.array(categorySchema),
    sources: z.array(sourceSchema),
    presets: z.array(presetSchema),
  })
  .strict();

export const catalogResponseSchema = z
  .object({
    catalog: catalogSchema,
    levels: z.array(z.enum(LEVELS)),
    streams: z.array(z.enum(STREAMS)),
    grades: z.array(gradeSchema),
  })
  .strict();
export type CatalogResponse = z.infer<typeof catalogResponseSchema>;

export const catalogSelectors = {
  inMedium: (subject: CatalogSubject, lang: Lang) => subject.mediums.includes(lang),
  streamSubjects: (catalog: Catalog, stream: Stream, lang: Lang) => {
    const list = catalog.subjects.filter((subject) => subject.level === "al" && subject.streams.includes(stream) && subject.mediums.includes(lang));
    const own = (subject: CatalogSubject) => (subject.primaryStream ?? subject.streams[0]) === stream;
    return [...list.filter(own), ...list.filter((subject) => !own(subject))];
  },
  olSubjects: (catalog: Catalog, lang: Lang) => catalog.subjects.filter((subject) => subject.level === "ol" && subject.mediums.includes(lang)),
  gradeSubjects: (catalog: Catalog, grade: Grade, lang: Lang) =>
    catalog.subjects.filter((subject) => subject.level === "grade" && subject.grades.includes(grade) && subject.mediums.includes(lang)),
  findSubject: (catalog: Catalog, level: Level, slug: string) => catalog.subjects.find((subject) => subject.level === level && subject.slug === slug),
  categoriesFor: (catalog: Catalog, subject: CatalogSubject, stream?: Stream) =>
    catalog.categories.filter(
      (category) =>
        category.levels.includes(subject.level) &&
        (category.streams.length === 0 || (stream != null && category.streams.includes(stream))) &&
        (category.subjectIds.length === 0 || category.subjectIds.includes(subject.id)),
    ),
  defaultCategoryFor: (categories: CatalogCategory[], level: Level) => {
    const preferred = level === "grade" ? "term-papers" : "past-papers";
    return categories.find((category) => category.slug === preferred) ?? categories.find((category) => category.isDefault);
  },
  presetsFor: (catalog: Catalog, level: Level, stream?: Stream) =>
    catalog.presets.filter((preset) => preset.level === level && (level !== "al" || preset.stream === stream)),
  sourceMap: (catalog: Catalog) => new Map(catalog.sources.map((source) => [source.id, source])),
  categoryMap: (catalog: Catalog) => new Map(catalog.categories.map((category) => [category.id, category])),
};
