"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { adminApi, describeError } from "./adminApi";
import { secondaryButtonClass } from "./ui";

/** Button → optional confirm dialog → PATCH/POST → refresh the server page. */
export function ConfirmButton({
  label,
  confirm,
  method = "PATCH",
  url,
  body,
  className = secondaryButtonClass,
}: {
  label: string;
  confirm?: string;
  method?: "POST" | "PATCH";
  url: string;
  body: unknown;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        className={className}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setError(null);
          const res = await adminApi(method, url, body);
          setBusy(false);
          if (res.ok) router.refresh();
          else setError(describeError(res));
        }}
      >
        {busy ? "…" : label}
      </button>
      {error ? <span className="text-xs text-margin">{error}</span> : null}
    </span>
  );
}
