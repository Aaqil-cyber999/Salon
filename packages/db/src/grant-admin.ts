import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createDatabase, platformAdmins, profiles } from "./index";

config();

const DATABASE_URL = process.env.DATABASE_URL;
const email = process.argv[2]?.trim().toLowerCase();

if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
if (!email) {
  console.error("Usage: npm run db:grant-admin -- you@example.com");
  process.exit(1);
}

async function main() {
  const handle = createDatabase(DATABASE_URL as string);

  try {
    const [profile] = await handle.db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email))
      .limit(1);

    if (!profile) {
      console.error(
        `No profile exists for ${email}. Sign in to the app once, then retry.`,
      );
      process.exitCode = 1;
      return;
    }

    await handle.db
      .insert(platformAdmins)
      .values({ userId: profile.id })
      .onConflictDoNothing();

    console.log(`Granted platform admin to ${email}.`);
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
