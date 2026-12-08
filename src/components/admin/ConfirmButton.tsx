"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { adminApi, describeError } from "./adminApi";
import { useAdminToast } from "./AdminToast";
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
  method?: "POST" | "PATCH" | "DELETE";
  url: string;
  body?: unknown;
  className?: string;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        className={className}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setError(null);
          const res = await adminApi(method, url, body);
          if (res.ok) {
            toast(`${label}: done`);
            startTransition(() => router.refresh());
          } else {
            setError(describeError(res));
            toast(describeError(res), { tone: "error" });
          }
          setBusy(false);
        }}
      >
        {busy ? <Loader2 aria-hidden size={15} className="animate-spin" /> : null}
        {label}
      </button>
      {error ? <span className="text-xs text-margin">{error}</span> : null}
    </span>
  );
}
