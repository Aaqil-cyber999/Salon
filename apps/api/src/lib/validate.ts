import type { Context } from "hono";
import { z } from "zod";
import { ApiError, validationError } from "../errors";

function toDetails(error: z.ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

export async function parseJson<T>(
  c: Context,
  schema: z.ZodType<T>,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError(400, "validation_error", "Request body must be valid JSON.");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw validationError("Check the highlighted fields.", toDetails(result.error));
  }
  return result.data;
}

export function parseQuery<T>(c: Context, schema: z.ZodType<T>): T {
  const raw: Record<string, string> = {};
  for (const [key, value] of Object.entries(c.req.query())) {
    if (value !== undefined && value !== "") raw[key] = value;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw validationError("Check the query parameters.", toDetails(result.error));
  }
  return result.data;
}

export function parseParams<T>(c: Context, schema: z.ZodType<T>): T {
  const result = schema.safeParse(c.req.param());
  if (!result.success) {
    throw validationError("Invalid path.", toDetails(result.error));
  }
  return result.data;
}

export function parseHeaderUuid(
  c: Context,
  name: string,
): string | undefined {
  const value = c.req.header(name);
  if (!value) return undefined;
  const parsed = z.string().uuid().safeParse(value);
  return parsed.success ? parsed.data : undefined;
}
