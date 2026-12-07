"use client";

import { useEffect } from "react";

/**
 * docs/15 P2: an admin screen crashed in the browser. Show the actual error (admin-only, English)
 * so it can be read on a phone, instead of Next's bare "Application error" page.
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("admin client error", error);
  }, [error]);
  return (
    <div role="alert" className="mx-auto max-w-lg rounded-xl border border-margin/30 bg-margin/5 p-4 text-sm">
      <h1 className="mb-1 text-lg font-bold">This screen hit an error</h1>
      <p className="mb-2 break-words text-ink-2">
        <b>{error.name}</b>: {error.message}
        {error.digest ? <span className="block text-xs">Server ref: {error.digest}</span> : null}
      </p>
      <p className="mb-3 text-xs text-ink-2">If your browser offered to translate this page, turn translation off for this site — it breaks live updates.</p>
      <button type="button" onClick={reset} className="inline-flex min-h-10 items-center rounded-lg bg-ink px-3.5 font-bold text-white">
        Try again
      </button>
    </div>
  );
}
