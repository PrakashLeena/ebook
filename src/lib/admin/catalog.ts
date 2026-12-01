import "server-only";

import { Types } from "mongoose";
import type { z } from "zod";

import { connectDb } from "@/lib/db/connect";
import { Category, DictionaryTerm, PackagePreset, Resource, Source, Subject } from "@/lib/db/models";
import { trusted } from "@/lib/db/trusted";
import { subjectKey } from "@/shared/i18n/dictionary";
import { type Grade, isLevel, type L3, type Level } from "@/shared/i18n/locales";
import { audit } from "@/lib/security/audit";
import type { CatalogEntity, categorySchema, presetSchema, sourceSchema, subjectSchema } from "@/lib/validation/admin.schema";

import { type Actor, AdminError, regenerateTitles } from "./resources";
import { revalidateCatalog, revalidateResources } from "./revalidate";

type SubjectInput = z.infer<typeof subjectSchema>;
type CategoryInput = z.infer<typeof categorySchema>;
type SourceInput = z.infer<typeof sourceSchema>;
type PresetInput = z.infer<typeof presetSchema>;
export type CatalogInput = SubjectInput | CategoryInput | SourceInput | PresetInput;

const SINGULAR: Record<CatalogEntity, string> = {
  subjects: "subject",
  categories: "category",
  sources: "source",
  presets: "preset",
};

type LooseL3 = { ta?: string | null; en?: string | null; si?: string | null };
const sameL3 = (a?: LooseL3 | null, b?: LooseL3 | null) => a?.en === b?.en && a?.si === b?.si && a?.ta === b?.ta;
const oid = (id: string) => new Types.ObjectId(id);

/** Keep the editable DictionaryTerm copy in sync with names edited on catalog screens. */
async function syncTerm(group: "subject" | "category" | "source", key: string, value: L3) {
  await DictionaryTerm.updateOne({ group, key }, { $set: { value } }, { upsert: true });
}

async function assertSubjectsExist(ids: string[], level?: Level) {
  if (ids.length === 0) return;
  const found = await Subject.countDocuments({ _id: trusted({ $in: ids.map(oid) }), ...(level ? { level } : {}) });
  if (found !== new Set(ids).size) throw new AdminError(400, level ? `All subjects must be ${level.toUpperCase()} subjects` : "Unknown subject");
}

// ── Create ──────────────────────────────────────────────────────────────────────────────────

export async function createCatalogEntity(entity: CatalogEntity, input: CatalogInput, actor: Actor) {
  await connectDb();
  let id: string;

  switch (entity) {
    case "subjects": {
      const v = input as SubjectInput;
      if (await Subject.exists({ level: v.level, slug: v.slug })) throw new AdminError(409, "A subject with this slug already exists at this level");
      const doc = await Subject.create({ ...v, grades: v.grades as Grade[] });
      await syncTerm("subject", subjectKey(v.level, v.slug), v.names);
      id = String(doc._id);
      break;
    }
    case "categories": {
      const v = input as CategoryInput;
      if (await Category.exists({ slug: v.slug })) throw new AdminError(409, "A category with this slug already exists");
      await assertSubjectsExist(v.subjectIds);
      const doc = await Category.create({ ...v, subjectIds: v.subjectIds.map(oid) });
      await syncTerm("category", v.slug, v.names);
      await syncTerm("category", `${v.slug}:singular`, v.singular);
      id = String(doc._id);
      break;
    }
    case "sources": {
      const v = input as SourceInput;
      if (await Source.exists({ slug: v.slug })) throw new AdminError(409, "A source with this slug already exists");
      const doc = await Source.create(v);
      await syncTerm("source", v.slug, v.names);
      id = String(doc._id);
      break;
    }
    case "presets": {
      const v = input as PresetInput;
      if (await PackagePreset.exists({ slug: v.slug })) throw new AdminError(409, "A preset with this slug already exists");
      await assertSubjectsExist(v.subjectIds, v.level);
      const doc = await PackagePreset.create({ ...v, subjectIds: v.subjectIds.map(oid) });
      id = String(doc._id);
      break;
    }
  }

  await audit({ actorId: actor.id, action: `${SINGULAR[entity]}.create`, targetType: SINGULAR[entity], targetId: id, after: input, ipHash: actor.ipHash, ua: actor.ua });
  revalidateCatalog();
  return { id };
}

// ── Update (slug is fixed forever: it is part of public URLs) ───────────────────────────────

export async function updateCatalogEntity(entity: CatalogEntity, id: string, input: CatalogInput, actor: Actor) {
  await connectDb();
  const _id = oid(id);
  let before: Record<string, unknown>;
  let regenerated = 0;
  let subjectIds: string[] = [];

  const regen = async (filter: Record<string, unknown>) => {
    const r = await regenerateTitles(filter);
    regenerated += r.changed;
    subjectIds = r.subjectIds;
  };

  switch (entity) {
    case "subjects": {
      const v = input as SubjectInput;
      const doc = await Subject.findById(_id);
      if (!doc) throw new AdminError(404, "Subject not found");
      if (v.slug !== doc.slug) throw new AdminError(400, "Slugs can't change (they are URLs)");
      if (v.level !== doc.level && (await Resource.exists({ subjectId: _id }))) throw new AdminError(400, "Level can't change while the subject has resources");
      before = doc.toObject();
      const namesChanged = !sameL3(doc.names, v.names);
      doc.set({ ...v, shortNames: v.shortNames, primaryStream: v.primaryStream, group: v.group });
      await doc.save();
      await syncTerm("subject", subjectKey(v.level, v.slug), v.names);
      if (namesChanged) await regen({ subjectId: _id });
      subjectIds.push(id);
      break;
    }
    case "categories": {
      const v = input as CategoryInput;
      const doc = await Category.findById(_id);
      if (!doc) throw new AdminError(404, "Category not found");
      if (v.slug !== doc.slug) throw new AdminError(400, "Slugs can't change (they are URLs)");
      await assertSubjectsExist(v.subjectIds);
      before = doc.toObject();
      const singularChanged = !sameL3(doc.singular, v.singular);
      doc.set({ ...v, subjectIds: v.subjectIds.map(oid), defaultPriceCents: v.defaultPriceCents });
      await doc.save();
      await syncTerm("category", v.slug, v.names);
      await syncTerm("category", `${v.slug}:singular`, v.singular);
      if (singularChanged) await regen({ categoryId: _id });
      break;
    }
    case "sources": {
      const v = input as SourceInput;
      const doc = await Source.findById(_id);
      if (!doc) throw new AdminError(404, "Source not found");
      if (v.slug !== doc.slug) throw new AdminError(400, "Slugs can't change (they are URLs)");
      before = doc.toObject();
      const namesChanged = !sameL3(doc.names, v.names);
      doc.set({ ...v, shortNames: v.shortNames });
      await doc.save();
      await syncTerm("source", v.slug, v.names);
      if (namesChanged) await regen({ sourceId: _id });
      break;
    }
    case "presets": {
      const v = input as PresetInput;
      const doc = await PackagePreset.findById(_id);
      if (!doc) throw new AdminError(404, "Preset not found");
      if (v.slug !== doc.slug) throw new AdminError(400, "Slugs can't change");
      await assertSubjectsExist(v.subjectIds, v.level);
      before = doc.toObject();
      doc.set({ ...v, stream: v.stream, subjectIds: v.subjectIds.map(oid) });
      await doc.save();
      break;
    }
  }

  await audit({
    actorId: actor.id,
    action: `${SINGULAR[entity]}.update`,
    targetType: SINGULAR[entity],
    targetId: id,
    before,
    after: { ...input, regeneratedTitles: regenerated },
    ipHash: actor.ipHash,
    ua: actor.ua,
  });
  revalidateCatalog();
  if (subjectIds.length || regenerated) revalidateResources(...subjectIds);
  return { id, regeneratedTitles: regenerated };
}

// ── Dictionary editor ───────────────────────────────────────────────────────────────────────

/**
 * Save a dictionary term, push it into the document that displays it (subject / category /
 * source names) and regenerate every affected resource title.
 */
export async function updateDictionaryTerm(id: string, value: L3, actor: Actor) {
  await connectDb();
  const term = await DictionaryTerm.findById(oid(id));
  if (!term) throw new AdminError(404, "Term not found");
  const before = { en: term.value.en, si: term.value.si, ta: term.value.ta };
  term.set("value", value);
  await term.save();

  let filter: Record<string, unknown> | null = null;
  const key = term.key;
  switch (term.group) {
    case "subject": {
      const [level, slug] = key.split(":");
      if (!isLevel(level) || !slug) break;
      const subject = await Subject.findOneAndUpdate({ level, slug }, { $set: { names: value } }, { new: true });
      if (subject) filter = { subjectId: subject._id };
      break;
    }
    case "category": {
      const [slug, kind] = key.split(":");
      const singular = kind === "singular";
      const category = await Category.findOneAndUpdate(
        { slug },
        singular ? { $set: { singular: value } } : { $set: { names: value } },
        { new: true },
      );
      if (category && singular) filter = { categoryId: category._id };
      break;
    }
    case "source": {
      const source = await Source.findOneAndUpdate({ slug: key }, { $set: { names: value } }, { new: true });
      if (source) filter = { sourceId: source._id };
      break;
    }
    case "level":
      filter = { level: key };
      break;
    case "part":
      filter = { part: key };
      break;
    case "term":
      if (/^term-[123]$/.test(key)) filter = { term: Number(key.slice(5)) };
      break;
    case "misc":
      if (/^grade-\d{1,2}$/.test(key)) filter = { grade: Number(key.slice(6)) };
      break;
  }

  const regen = filter ? await regenerateTitles(filter) : { matched: 0, changed: 0, subjectIds: [] };
  await audit({
    actorId: actor.id,
    action: "dictionary.update",
    targetType: "dictionaryTerm",
    targetId: id,
    before: { group: term.group, key, value: before },
    after: { group: term.group, key, value, regeneratedTitles: regen.changed },
    ipHash: actor.ipHash,
    ua: actor.ua,
  });
  revalidateCatalog();
  if (regen.changed) revalidateResources(...regen.subjectIds);
  return { id, regeneratedTitles: regen.changed, matched: regen.matched };
}
