import { getAccessToken } from "./auth-token";
import { ApiError } from "./api-error";

export { ApiError };

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";

/* Hosted builds have no server; those requests are answered by Supabase. */
const STATIC_MODE =
  (import.meta.env.VITE_PUBLIC_DATA_MODE as string | undefined) === "supabase";

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
  headers?: Record<string, string>;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (STATIC_MODE && !path.startsWith("/public")) {
    if (options.auth) {
      const token = await getAccessToken();
      if (!token) {
        throw new ApiError(401, "unauthorized", "Please sign in again.");
      }
    }
    // Hosted-only code. Loading it on demand keeps the dashboard/admin data
    // adapter out of the first paint for normal (server-backed) builds.
    const { staticApiRequest } = await import("./static-api");
    return staticApiRequest<T>(options.method ?? "GET", path, options.body);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options.headers,
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  if (options.auth) {
    const token = await getAccessToken();
    if (!token) {
      throw new ApiError(401, "unauthorized", "Please sign in again.");
    }
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch {
    throw new ApiError(
      0,
      "network_error",
      "We could not reach the server. Check your connection and try again.",
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: unknown } })
      ?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "internal_error",
      error?.message ?? "Something went wrong. Please try again.",
      error?.details,
    );
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  put: <T>(path: string, body?: unknown, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "PUT", body }),
  delete: <T>(path: string, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<T>(path, { ...options, method: "DELETE" }),
};
