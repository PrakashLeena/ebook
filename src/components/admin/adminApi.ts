"use client";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; details?: { path: string; message: string }[] };

/** JSON call to /api/admin/* with friendly errors (never throws). */
export async function adminApi<T = unknown>(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string; details?: { path: string; message: string }[] }) | null;
    if (res.ok) return { ok: true, data: data as T };
    const error =
      res.status === 401 ? "Your admin session expired — log in again." : res.status === 403 ? "Not allowed." : (data?.error ?? `HTTP ${res.status}`);
    return { ok: false, status: res.status, error, details: data?.details };
  } catch {
    return { ok: false, status: 0, error: "Network error — check your connection." };
  }
}

/** "path: message" lines for validation errors. */
export const describeError = (r: Extract<ApiResult<unknown>, { ok: false }>) =>
  r.details?.length ? `${r.error}: ${r.details.map((d) => `${d.path || "form"} — ${d.message}`).join("; ")}` : r.error;
