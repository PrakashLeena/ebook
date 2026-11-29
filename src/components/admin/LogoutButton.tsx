"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

/** POST /api/auth/sign-out, then go home. */
export function LogoutButton({ label = "Logout", redirectTo = "/" }: { label?: string; redirectTo?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        window.location.href = redirectTo;
      }}
      className="flex min-h-9 items-center gap-1.5 rounded-lg border border-white/30 px-2.5 text-sm font-semibold disabled:opacity-50"
    >
      <LogOut aria-hidden size={15} />
      {label}
    </button>
  );
}
