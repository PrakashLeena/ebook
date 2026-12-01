import { authClient } from "./auth-client";
import { API_URL } from "./config";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiUrl(path: string): string {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("API paths must be relative to the configured API origin");
  return `${API_URL}${path}`;
}

export async function authHeaders(): Promise<Record<string, string>> {
  const cookie = await authClient.getCookie();
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  const session = await authClient.getSession();
  const token = session.data?.session?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function apiJson<T>(
  path: string,
  options: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown; authenticated?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.authenticated) Object.assign(headers, await authHeaders());

  const response = await fetch(apiUrl(path), {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}
