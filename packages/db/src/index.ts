import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * from "./schema";
export { schema };

export type Db = PostgresJsDatabase<typeof schema>;
export type DbTransaction = Parameters<
  Parameters<Db["transaction"]>[0]
>[0];
export type DbClient = Db | DbTransaction;

export type DatabaseHandle = {
  db: Db;
  sql: ReturnType<typeof postgres>;
  close: () => Promise<void>;
};

/**
 * Creates a Postgres connection that is safe to use through Supabase's
 * poolers: `prepare: false` disables named prepared statements, which the
 * transaction pooler cannot route.
 */
export function createDatabase(connectionString: string): DatabaseHandle {
  const sql = postgres(connectionString, {
    prepare: false,
    max: 10,
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => undefined,
  });
  const db = drizzle(sql, { schema });
  return {
    db,
    sql,
    close: () => sql.end({ timeout: 5 }),
  };
}
