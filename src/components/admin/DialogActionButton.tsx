"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
import { buttonClass, inputClass, secondaryButtonClass } from "./ui";

export type DialogField = { name: string; label: string; required?: boolean; pattern?: string; minLength?: number; maxLength?: number; placeholder?: string; hint?: string };

/**
 * Button → modal with a short explanation and the fields the action needs (payment ID, reason) →
 * POST/DELETE → refresh (docs/19 T4). Server re-validates everything; the form only helps.
 */
export function DialogActionButton({
  label,
  title,
  description,
  fields = [],
  url,
  method = "POST",
  body = {},
  submitLabel,
  danger = false,
  className = secondaryButtonClass,
}: {
  label: string;
  title: string;
  description: string;
  fields?: DialogField[];
  url: string;
  method?: "POST" | "DELETE";
  body?: Record<string, unknown>;
  submitLabel?: string;
  danger?: boolean;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  async function submit(form: HTMLFormElement) {
    const values = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v !== ""));
    setBusy(true);
    setError(null);
    const res = await adminApi<{ message?: string }>(method, url, method === "DELETE" ? undefined : { ...body, ...values });
    setBusy(false);
    if (!res.ok) {
      setError(describeError(res));
      return;
    }
    dialog.current?.close();
    toast(res.data.message ?? `${label}: done`);
    startTransition(() => router.refresh());
  }

  return (
    <>
      <button type="button" className={className} onClick={() => { setError(null); dialog.current?.showModal(); }}>
        {label}
      </button>
      <dialog ref={dialog} aria-labelledby={`${formId}-t`} className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-ink/40">
        <form
          id={formId}
          className="flex flex-col gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          <h2 id={`${formId}-t`} className="text-lg font-extrabold">
            {title}
          </h2>
          <p className="text-sm text-ink-2">{description}</p>
          {fields.map((f) => (
            <label key={f.name} className="flex flex-col gap-1 text-sm font-semibold">
              {f.label}
              <input
                name={f.name}
                required={f.required}
                pattern={f.pattern}
                minLength={f.minLength}
                maxLength={f.maxLength}
                placeholder={f.placeholder}
                autoComplete="off"
                className={inputClass}
              />
              {f.hint ? <span className="text-xs font-normal text-ink-2">{f.hint}</span> : null}
            </label>
          ))}
          {error ? (
            <p role="alert" className="rounded-lg bg-margin/10 p-2 text-sm text-margin">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => dialog.current?.close()}>
              Close
            </button>
            <button type="submit" disabled={busy} aria-busy={busy} className={danger ? `${buttonClass} !bg-margin` : buttonClass}>
              {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
              {submitLabel ?? label}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** "Delete stale unpaid orders": counts first (dry run), then deletes after a second click. */
export function StaleOrdersButton({ days = 7 }: { days?: number }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    setBusy(true);
    const res = await adminApi<{ count: number; message: string }>("POST", "/api/admin/orders", { action: "delete-stale", olderThanDays: days, dryRun });
    setBusy(false);
    if (!res.ok) return toast(describeError(res), { tone: "error" });
    if (dryRun) return setCount(res.data.count);
    setCount(null);
    toast(res.data.message);
    startTransition(() => router.refresh());
  }

  if (count == null)
    return (
      <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => void run(true)}>
        {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
        Delete stale unpaid (&gt; {days} days)…
      </button>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      {count === 0 ? (
        <>Nothing to delete.</>
      ) : (
        <>
          <b>{count}</b> unpaid order(s) older than {days} days, no entitlement.
          <button type="button" className={`${buttonClass} !bg-margin`} disabled={busy} onClick={() => void run(false)}>
            {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
            Delete {count}
          </button>
        </>
      )}
      <button type="button" className={secondaryButtonClass} onClick={() => setCount(null)}>
        Cancel
      </button>
    </span>
  );
}
