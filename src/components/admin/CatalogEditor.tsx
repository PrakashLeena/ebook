"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { AdminCatalog } from "@/lib/admin/queries";
import { STREAM } from "@/shared/i18n/dictionary";
import { GRADES, LANGS, type L3, LEVELS, SOURCE_TYPES, STREAMS, SUBJECT_GROUPS } from "@/shared/i18n/locales";
import { type CatalogEntity, catalogSchemas } from "@/lib/validation/admin.schema";

import { adminApi, describeError } from "./adminApi";
import { buttonClass, Field, inputClass, secondaryButtonClass } from "./ui";

type Values = Record<string, unknown>;

const EMPTY_L3: L3 = { en: "", si: "", ta: "" };

/** Optional L3 (shortNames): all three empty → omitted. */
const optionalL3 = (v: unknown): L3 | undefined => {
  const x = v as L3 | undefined;
  return x && (x.en || x.si || x.ta) ? x : undefined;
};

/** Create / edit form for subjects, categories, sources and presets (same Zod schemas as the API). */
export function CatalogEditor({
  entity,
  id,
  initial,
  catalog,
}: {
  entity: CatalogEntity;
  id?: string;
  initial: Values;
  catalog: AdminCatalog;
}) {
  const router = useRouter();
  const [v, setV] = useState<Values>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const set = (k: string, value: unknown) => setV((prev) => ({ ...prev, [k]: value }));

  const toggleIn = (k: string, item: string | number) => {
    const list = (v[k] as (string | number)[]) ?? [];
    set(k, list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  function l3Inputs(k: string, label: string) {
    const value = (v[k] as L3 | undefined) ?? EMPTY_L3;
    return (
      <fieldset className="grid grid-cols-1 gap-2 rounded-lg border border-line p-2 md:col-span-2 md:grid-cols-3">
        <legend className="px-1 text-xs font-bold text-ink-2">{label}</legend>
        {(["en", "si", "ta"] as const).map((lang) => (
          <Field key={lang} label={lang.toUpperCase()}>
            <input lang={lang} className={inputClass} value={value[lang]} onChange={(e) => set(k, { ...value, [lang]: e.target.value })} />
          </Field>
        ))}
      </fieldset>
    );
  }

  function checks<T extends string | number>(k: string, label: string, options: readonly T[], labelOf: (o: T) => string = String) {
    const list = (v[k] as T[]) ?? [];
    return (
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-line p-2 md:col-span-2">
        <legend className="px-1 text-xs font-bold text-ink-2">{label}</legend>
        {options.map((o) => (
          <label key={String(o)} className="flex min-h-9 items-center gap-1.5 text-sm">
            <input type="checkbox" checked={list.includes(o)} onChange={() => toggleIn(k, o)} />
            {labelOf(o)}
          </label>
        ))}
      </fieldset>
    );
  }

  const bool = (k: string, label: string) => (
    <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
      <input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} />
      {label}
    </label>
  );

  async function save() {
    setError(null);
    setSaved(null);
    const payload: Values = { ...v };
    if ("shortNames" in payload || entity === "subjects" || entity === "sources") payload.shortNames = optionalL3(payload.shortNames);
    for (const k of Object.keys(payload)) if (payload[k] === "" || payload[k] === undefined) delete payload[k];
    if (entity === "subjects" && payload.level !== "ol") delete payload.group;
    if (entity === "presets" && payload.level !== "al") delete payload.stream;

    const parsed = catalogSchemas[entity].safeParse(payload);
    if (!parsed.success) return setError(parsed.error.issues.map((i) => `${i.path.join(".") || "form"}: ${i.message}`).join("; "));

    setBusy(true);
    const res = id
      ? await adminApi<{ regeneratedTitles?: number }>("PATCH", `/api/admin/catalog/${entity}/${id}`, parsed.data)
      : await adminApi<{ id: string }>("POST", `/api/admin/catalog/${entity}`, parsed.data);
    setBusy(false);
    if (!res.ok) return setError(describeError(res));
    const regen = (res.data as { regeneratedTitles?: number }).regeneratedTitles;
    setSaved(`Saved${regen ? ` · ${regen} resource title(s) regenerated` : ""}.`);
    router.refresh();
    if (!id) router.push(`/admin/${entity}`);
  }

  const level = v.level as string | undefined;
  const subjectsForPreset = catalog.subjects.filter((s) => s.level === level && (level !== "al" || s.streams.includes(v.stream as never)));

  return (
    <div className="mb-6 rounded-xl border-2 border-ink p-3">
      <h2 className="mb-3 text-sm font-bold">{id ? `Edit ${String(v.slug)}` : "New"}</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="Slug (fixed once created — it is part of URLs)">
          <input className={inputClass} value={String(v.slug ?? "")} disabled={Boolean(id)} onChange={(e) => set("slug", e.target.value.toLowerCase())} />
        </Field>
        <Field label="Order">
          <input type="number" min={0} className={inputClass} value={Number(v.order ?? 0)} onChange={(e) => set("order", Number(e.target.value))} />
        </Field>
        {l3Inputs("names", entity === "categories" ? "Tab label (plural)" : "Names")}

        {entity === "subjects" ? (
          <>
            <Field label="Level">
              <select className={inputClass} value={level} disabled={Boolean(id)} onChange={(e) => set("level", e.target.value)}>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {level === "ol" ? (
              <Field label="Group (O/L list)">
                <select className={inputClass} value={String(v.group ?? "")} onChange={(e) => set("group", e.target.value || undefined)}>
                  <option value="">—</option>
                  {SUBJECT_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {level === "al" ? (
              <>
                {checks("streams", "Streams (a shared subject appears in every ticked stream)", STREAMS, (s) => STREAM[s].en)}
                <Field label="Primary stream (canonical URL)">
                  <select className={inputClass} value={String(v.primaryStream ?? "")} onChange={(e) => set("primaryStream", e.target.value || undefined)}>
                    <option value="">First ticked stream</option>
                    {((v.streams as string[]) ?? []).map((s) => (
                      <option key={s} value={s}>
                        {STREAM[s as keyof typeof STREAM].en}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            ) : null}
            {level === "grade" ? checks("grades", "Grades", GRADES) : null}
            {checks("mediums", "Mediums", LANGS)}
            {l3Inputs("shortNames", "Short names (optional, e.g. ET / BST)")}
          </>
        ) : null}

        {entity === "categories" ? (
          <>
            {l3Inputs("singular", "Singular (used in generated titles)")}
            {checks("levels", "Levels", LEVELS)}
            {checks("streams", "Streams (none ticked = all)", STREAMS, (s) => STREAM[s].en)}
            <Field label="Only these subjects (none selected = all)" className="md:col-span-2">
              <select
                multiple
                size={6}
                className={`${inputClass} h-auto`}
                value={(v.subjectIds as string[]) ?? []}
                onChange={(e) => set("subjectIds", [...e.target.selectedOptions].map((o) => o.value))}
              >
                {catalog.subjects
                  .filter((s) => ((v.levels as string[]) ?? []).includes(s.level))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.names.en} ({s.level})
                    </option>
                  ))}
              </select>
            </Field>
            {bool("isDefault", "Default tab (always shown)")}
            {bool("supportsYearRange", "Year-range ZIP")}
            {bool("defaultPaid", "Paid by default")}
            <Field label="Default price (LKR)">
              <input
                type="number"
                min={1}
                className={inputClass}
                value={v.defaultPriceCents ? Number(v.defaultPriceCents) / 100 : ""}
                onChange={(e) => set("defaultPriceCents", e.target.value ? Math.round(Number(e.target.value) * 100) : undefined)}
              />
            </Field>
          </>
        ) : null}

        {entity === "sources" ? (
          <>
            <Field label="Type">
              <select className={inputClass} value={String(v.type)} onChange={(e) => set("type", e.target.value)}>
                {SOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            {bool("showAsGradeChip", "Show as a filter chip on grade pages")}
            {l3Inputs("shortNames", "Short names (optional)")}
          </>
        ) : null}

        {entity === "presets" ? (
          <>
            <Field label="Level">
              <select className={inputClass} value={level} onChange={(e) => set("level", e.target.value)}>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            {level === "al" ? (
              <Field label="Stream">
                <select className={inputClass} value={String(v.stream ?? "")} onChange={(e) => set("stream", e.target.value)}>
                  {STREAMS.map((s) => (
                    <option key={s} value={s}>
                      {STREAM[s].en}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {checks(
              "subjectIds",
              "Subjects (max 6)",
              subjectsForPreset.map((s) => s.id),
              (sid) => catalog.subjects.find((s) => s.id === sid)?.names.en ?? sid,
            )}
          </>
        ) : null}

        {bool("active", "Active (shown on the site)")}
      </div>

      {error ? <p className="mt-2 rounded-lg bg-margin/10 p-2 text-sm text-margin">{error}</p> : null}
      {saved ? <p className="mt-2 rounded-lg bg-free-tint p-2 text-sm text-free">{saved}</p> : null}
      <div className="mt-3 flex gap-2">
        <button type="button" className={buttonClass} disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className={secondaryButtonClass} onClick={() => router.push(`/admin/${entity}`)}>
          Close
        </button>
      </div>
    </div>
  );
}
