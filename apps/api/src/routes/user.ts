import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import {
  platformAdmins,
  profiles,
  shopMembers,
  shops,
  staff,
  type ProfileRow,
} from "@barberbook/db";
import { selfSignupShopSchema } from "@barberbook/shared/schemas";
import type { MeResponse } from "@barberbook/shared";
import type { AppContext } from "../context";
import { isSelfSignupEnabled } from "../env";
import { forbidden } from "../errors";
import { parseJson } from "../lib/validate";
import { requireAuth } from "../middleware";
import { createAdminShop } from "../repos/admin";

const userRoutes = new Hono<AppContext>();

export async function upsertProfile(c: {
  get: <K extends "db" | "userId" | "userEmail">(
    key: K,
  ) => AppContext["Variables"][K];
}): Promise<ProfileRow> {
  const { db } = c.get("db");
  const userId = c.get("userId");
  const email = c.get("userEmail");
  const [existing] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!existing) {
    const [created] = await db
      .insert(profiles)
      .values({ id: userId, email: email ?? `${userId}@unknown.local` })
      .returning();
    if (!created) throw new Error("Failed to create profile");
    return created;
  }
  if (email && existing.email !== email) {
    const [updated] = await db
      .update(profiles)
      .set({ email })
      .where(eq(profiles.id, userId))
      .returning();
    if (updated) return updated;
  }
  return existing;
}

userRoutes.get("/me", requireAuth, async (c) => {
  const { db } = c.get("db");

  // The profile upsert, memberships and admin flag are independent; one
  // round trip instead of three keeps dashboard boot fast on high latency.
  const [profile, memberships, admin] = await Promise.all([
    upsertProfile(c),
    db
      .select({
        shopId: shopMembers.shopId,
        shopName: shops.name,
        shopSlug: shops.slug,
        shopStatus: shops.status,
        role: shopMembers.role,
        staffId: staff.id,
      })
      .from(shopMembers)
      .innerJoin(shops, eq(shops.id, shopMembers.shopId))
      .leftJoin(
        staff,
        and(
          eq(staff.shopId, shopMembers.shopId),
          eq(staff.memberId, shopMembers.id),
        ),
      )
      .where(
        and(
          eq(shopMembers.userId, c.get("userId")),
          eq(shopMembers.isActive, true),
        ),
      )
      .orderBy(shops.name),
    db
      .select({ userId: platformAdmins.userId })
      .from(platformAdmins)
      .where(eq(platformAdmins.userId, c.get("userId")))
      .limit(1),
  ]);

  const response: MeResponse = {
    profile: {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone,
    },
    memberships: memberships.map((row) => ({
      shopId: row.shopId,
      shopName: row.shopName,
      shopSlug: row.shopSlug,
      shopStatus: row.shopStatus,
      role: row.role,
      staffId: row.staffId,
    })),
    isPlatformAdmin: admin.length > 0,
  };
  return c.json(response);
});

userRoutes.post("/shops", requireAuth, async (c) => {
  if (!isSelfSignupEnabled(c.env)) {
    throw forbidden("Self-service signup is not open yet.");
  }
  const body = await parseJson(c, selfSignupShopSchema);
  const profile = await upsertProfile(c);
  const { db } = c.get("db");
  const shop = await createAdminShop(
    db,
    {
      name: body.name,
      slug: body.slug,
      timezone: body.timezone,
      ownerEmail: profile.email,
    },
    profile,
    // Self-service shops stay hidden and locked until a platform admin
    // approves them from /admin.
    { status: "pending" },
  );
  return c.json({ shopId: shop.id, slug: shop.slug, status: shop.status }, 201);
});

export default userRoutes;
