import { createDatabase, type DatabaseHandle } from "@barberbook/db";
import type { Bindings } from "./env";
import { resolveDatabaseUrl } from "./env";

const handles = new Map<string, DatabaseHandle>();

/**
 * One pooled Postgres connection per isolate/process. Keyed by URL so tests
 * can point at a different database without reusing a stale pool.
 */
export function getDatabase(env: Bindings): DatabaseHandle {
  const url = resolveDatabaseUrl(env);
  const existing = handles.get(url);
  if (existing) return existing;
  const handle = createDatabase(url);
  handles.set(url, handle);
  return handle;
}
