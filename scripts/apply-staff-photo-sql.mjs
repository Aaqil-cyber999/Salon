/**
 * Applies the staff photo storage policies (0013).
 * Idempotent; run with: node scripts/apply-staff-photo-sql.mjs
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const file = fileURLToPath(
  new URL("../packages/db/migrations/0013_staff_photo_uploads.sql", import.meta.url),
);
const statements = readFileSync(file, "utf8")
  .split("--> statement-breakpoint")
  .map((statement) => statement.trim())
  .filter(Boolean);

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });

try {
  await sql.begin(async (tx) => {
    for (const statement of statements) {
      await tx.unsafe(statement);
    }
  });
  console.log("staff photo SQL applied");
} catch (error) {
  console.error("FAILED");
  console.error(error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
