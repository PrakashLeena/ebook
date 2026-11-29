"use client";

import { useCallback, useRef, useState } from "react";

export type SkippedPaid = { id: string; title: string; price: string };

export type PackageResult = {
  url?: string;
  fileCount: number;
  sizeBytes: number;
  skippedPaid: SkippedPaid[];
  cached?: boolean;
};

export type PackageState =
  | { status: "idle" }
  | { status: "verify" } // Turnstile shown, waiting for a token
  | { status: "preparing" }
  | { status: "ready"; result: PackageResult }
  | { status: "empty"; result: PackageResult }
  | { status: "error"; message: string; result?: PackageResult };

export type PackageErrorStrings = {
  verifyHuman: string;
  narrowRange: string;
  tooManyRequests: string;
  errorGeneric: string;
};

/**
 * POST /api/package flow shared by the year-range picker and the package builder:
 * click → Turnstile (single-use token) → POST → "preparing" → ready (navigate to the presigned URL).
 */
export function usePackageRequest(strings: PackageErrorStrings) {
  const [state, setState] = useState<PackageState>({ status: "idle" });
  const [widgetKey, setWidgetKey] = useState(0);
  const pending = useRef<Record<string, unknown> | null>(null);

  /** Ask for a ZIP: shows Turnstile; the POST happens once a token arrives. */
  const start = useCallback((body: Record<string, unknown>) => {
    pending.current = body;
    setWidgetKey((k) => k + 1);
    setState({ status: "verify" });
  }, []);

  const onToken = useCallback(
    async (token: string | null) => {
      const body = pending.current;
      if (!token || !body) return;
      pending.current = null;
      setState({ status: "preparing" });
      let res: Response;
      try {
        res = await fetch("/api/package", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, turnstileToken: token }),
        });
      } catch {
        setState({ status: "error", message: strings.errorGeneric });
        return;
      }
      const data = (await res.json().catch(() => null)) as (PackageResult & { error?: string }) | null;
      if (res.ok && data) {
        if (data.url) {
          setState({ status: "ready", result: data });
          window.location.href = data.url; // native download manager handles the ZIP
        } else {
          setState({ status: "empty", result: data });
        }
        return;
      }
      const message =
        res.status === 403
          ? strings.verifyHuman
          : res.status === 413
            ? strings.narrowRange
            : res.status === 429
              ? strings.tooManyRequests
              : strings.errorGeneric;
      setState({ status: "error", message });
    },
    [strings],
  );

  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, start, onToken, reset, widgetKey };
}
