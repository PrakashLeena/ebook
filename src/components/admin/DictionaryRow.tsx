"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { L3 } from "@/shared/i18n/locales";

import { adminApi, describeError } from "./adminApi";
import { buttonClass, inputClass } from "./ui";

/** One editable term: EN / SI / TA inputs + Save (regenerates affected titles). */
export function DictionaryRow({ id, group, termKey, value, usedBy }: { id: string; group: string; termKey: string; value: L3; usedBy: number | null }) {
  const router = useRouter();
  const [v, setV] = useState<L3>(value);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const dirty = v.en !== value.en || v.si !== value.si || v.ta !== value.ta;

  return (
    <tr data-term={`${group}:${termKey}`}>
      <td className="text-xs whitespace-nowrap">
        <b>{group}</b>
        <span className="block text-ink-2">{termKey}</span>
        {usedBy != null ? <span className="block text-ink-2">used by {usedBy}</span> : null}
      </td>
      {(["en", "si", "ta"] as const).map((lang) => (
        <td key={lang} className="min-w-[180px]">
          <input aria-label={`${termKey} ${lang}`} lang={lang} className={inputClass} value={v[lang]} onChange={(e) => setV({ ...v, [lang]: e.target.value })} />
        </td>
      ))}
      <td className="whitespace-nowrap">
        <button
          type="button"
          className={buttonClass}
          disabled={!dirty || busy || !v.en.trim() || !v.si.trim() || !v.ta.trim()}
          onClick={async () => {
            setBusy(true);
            setNote(null);
            const res = await adminApi<{ regeneratedTitles: number }>("PATCH", `/api/admin/dictionary/${id}`, { value: v });
            setBusy(false);
            if (!res.ok) return setNote(describeError(res));
            setNote(`Saved · ${res.data.regeneratedTitles} title(s) regenerated`);
            router.refresh();
          }}
        >
          {busy ? "…" : "Save"}
        </button>
        {note ? <span className="mt-1 block text-xs">{note}</span> : null}
      </td>
    </tr>
  );
}
