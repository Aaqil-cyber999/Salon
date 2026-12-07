import { config } from "dotenv";
import { and, desc, eq } from "drizzle-orm";
import {
  createDatabase,
  profiles,
  shopMembers,
  shops,
  staff,
} from "./index";

config();

const DATABASE_URL = process.env.DATABASE_URL;
const email = process.argv[2]?.trim().toLowerCase();
const slug = process.argv[3]?.trim() || "ceylon-fade";

if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
if (!email) {
  console.error(
    "Usage: npm run db:attach-owner -- owner@example.com [shop-slug]",
  );
  process.exit(1);
}

async function main() {
  const handle = createDatabase(DATABASE_URL as string);
  const db = handle.db;

  try {
    const [profile] = await db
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

    const [shop] = await db
      .select()
      .from(shops)
      .where(eq(shops.slug, slug))
      .limit(1);
    if (!shop) {
      console.error(`No shop exists with slug "${slug}".`);
      process.exitCode = 1;
      return;
    }

    await db.transaction(async (tx) => {
      const [currentOwner] = await tx
        .select()
        .from(shopMembers)
        .where(
          and(
            eq(shopMembers.shopId, shop.id),
            eq(shopMembers.role, "owner"),
          ),
        )
        .orderBy(desc(shopMembers.createdAt))
        .limit(1);

      const [existingMembership] = await tx
        .select()
        .from(shopMembers)
        .where(
          and(
            eq(shopMembers.shopId, shop.id),
            eq(shopMembers.userId, profile.id),
          ),
        )
        .limit(1);

      if (existingMembership) {
        await tx
          .update(shopMembers)
          .set({ role: "owner", isActive: true })
          .where(eq(shopMembers.id, existingMembership.id));

        // Keep the barber record attached to the now-promoted membership.
        if (currentOwner) {
          await tx
            .update(staff)
            .set({ memberId: existingMembership.id })
            .where(
              and(
                eq(staff.shopId, shop.id),
                eq(staff.memberId, currentOwner.id),
              ),
            );
        }

        if (currentOwner && currentOwner.id !== existingMembership.id) {
          await tx
            .delete(shopMembers)
            .where(eq(shopMembers.id, currentOwner.id));
        }
      } else if (currentOwner) {
        await tx
          .update(shopMembers)
          .set({ userId: profile.id, isActive: true })
          .where(eq(shopMembers.id, currentOwner.id));
      } else {
        const [member] = await tx
          .insert(shopMembers)
          .values({ shopId: shop.id, userId: profile.id, role: "owner" })
          .returning();
        if (!member) throw new Error("Failed to create owner membership");
        await tx.insert(staff).values({
          shopId: shop.id,
          memberId: member.id,
          displayName: profile.fullName ?? profile.email,
          sortOrder: 0,
        });
      }
    });

    console.log(`Attached ${email} as owner of /${shop.slug}.`);
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
