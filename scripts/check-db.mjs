import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");
const sql = postgres(url, { prepare: false, max: 1 });

const tables = await sql`
  select tablename, rowsecurity
  from pg_tables where schemaname = 'public' order by tablename`;
console.log("tables:", tables.map((t) => `${t.tablename}${t.rowsecurity ? "(rls)" : ""}`).join(", "));

const migrations = await sql`select * from drizzle.__drizzle_migrations order by created_at`.catch(
  (e) => ({ error: e.message }),
);
console.log("migrations:", migrations);

const constraint = await sql`
  select conname from pg_constraint where conname = 'bookings_no_overlap'`;
console.log("exclusion constraint:", constraint);

const ext = await sql`select extname from pg_extension where extname = 'btree_gist'`;
console.log("btree_gist:", ext);

const grants = await sql`
  select grantee, privilege_type from information_schema.role_table_grants
  where table_schema='public' and grantee in ('anon','authenticated') limit 5`;
console.log("anon/authenticated grants:", grants);

await sql.end({ timeout: 5 });
