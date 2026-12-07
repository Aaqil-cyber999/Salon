import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });
const db = drizzle(sql);

try {
  await migrate(db, { migrationsFolder: "packages/db/migrations" });
  console.log("migrations applied");
} catch (error) {
  console.error("MIGRATION FAILED");
  console.error(error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
