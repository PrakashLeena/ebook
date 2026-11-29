"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { adminApi, describeError } from "./adminApi";
import { buttonClass, Field, inputClass, secondaryButtonClass } from "./ui";

/** Grant (or revoke) access to a paid resource for a user by email — audited server-side. */
export function GrantForm({ resources }: { resources: { id: string; title: string }[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [resourceId, setResourceId] = useState(resources[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: "grant" | "revoke") {
    if (action === "revoke" && !window.confirm(`Remove access for ${email}?`)) return;
    setBusy(true);
    setMessage(null);
    const res = await adminApi("POST", "/api/admin/entitlements", { action, email, resourceId });
    setBusy(false);
    setMessage(res.ok ? (action === "grant" ? "Access granted." : "Access removed.") : describeError(res));
    if (res.ok) router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
      <Field label="User email">
        <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Paid resource">
        <select className={inputClass} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </Field>
      <button type="button" className={buttonClass} disabled={busy || !email || !resourceId} onClick={() => run("grant")}>
        Grant
      </button>
      <button type="button" className={secondaryButtonClass} disabled={busy || !email || !resourceId} onClick={() => run("revoke")}>
        Revoke
      </button>
      {message ? <p className="text-sm md:col-span-4">{message}</p> : null}
    </div>
  );
}
