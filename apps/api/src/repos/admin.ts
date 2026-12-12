import { and, count, desc, eq, gte, ilike, inArray, lt, or, sql } from "drizzle-orm";
import {
  bookings,
  profiles,
  shopMembers,
  shopSettings,
  shops,
  staff,
  type DbClient,
  type ProfileRow,
  type Shop,
  type ShopSettingsRow,
} from "@barberbook/db";
import type { ShopStatus } from "@barberbook/shared";
import {
  endOfLocalDayUtc,
  localDateOf,
  startOfLocalDayUtc,
} from "@barberbook/shared";
import type { AdminShopCreateInput } from "@barberbook/shared/schemas";
import { conflict, notFound } from "../errors";

export type AdminShopSummary = {
  shop: Shop;
  settings: ShopSettingsRow;
  ownerEmail: string | null;
  ownerName: string | null;
  bookingCount: number;
};

async function ownersForShops(
  db: DbClient,
  shopIds: string[],
): Promise<Map<string, { email: string; name: string | null }>> {
  const result = new Map<string, { email: string; name: string | null }>();
  if (shopIds.length === 0) return result;
  const rows = await db
    .select({
      shopId: shopMembers.shopId,
      email: profiles.email,
      fullName: profiles.fullName,
    })
    .from(shopMembers)
    .innerJoin(profiles, eq(profiles.id, shopMembers.userId))
    .where(
      and(
        inArray(shopMembers.shopId, shopIds),
        eq(shopMembers.role, "owner"),
      ),
    );
  for (const row of rows) {
    if (!result.has(row.shopId)) {
      result.set(row.shopId, { email: row.email, name: row.fullName });
    }
  }
  return result;
}

export async function listAdminShops(
  db: DbClient,
  options: { q?: string; status?: ShopStatus; limit?: number },
): Promise<AdminShopSummary[]> {
  const conditions = [];
  if (options.status) conditions.push(eq(shops.status, options.status));
  if (options.q) {
    const like = `%${options.q}%`;
    const filter = or(ilike(shops.name, like), ilike(shops.slug, like));
    if (filter) conditions.push(filter);
  }

  const rows = await db
    .select({ shop: shops, settings: shopSettings })
    .from(shops)
    .innerJoin(shopSettings, eq(shopSettings.shopId, shops.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(shops.createdAt))
    .limit(Math.min(options.limit ?? 50, 100));

  const shopIds = rows.map((row) => row.shop.id);
  const [owners, counts] = await Promise.all([
    ownersForShops(db, shopIds),
    shopIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            shopId: bookings.shopId,
            total: sql<number>`count(*)::int`,
          })
          .from(bookings)
          .where(inArray(bookings.shopId, shopIds))
          .groupBy(bookings.shopId),
  ]);

  const countMap = new Map(
    counts.map((row) => [row.shopId, Number(row.total)]),
  );

  return rows.map((row) => ({
    shop: row.shop,
    settings: row.settings,
    ownerEmail: owners.get(row.shop.id)?.email ?? null,
    ownerName: owners.get(row.shop.id)?.name ?? null,
    bookingCount: countMap.get(row.shop.id) ?? 0,
  }));
}

export async function getAdminShop(
  db: DbClient,
  shopId: string,
): Promise<
  AdminShopSummary & {
    upcomingCount: number;
    staffCount: number;
    appointmentCount: number;
    appointmentCompleted: number;
    walkInCount: number;
    walkInCompleted: number;
  }
> {
  const [row] = await db
    .select({ shop: shops, settings: shopSettings })
    .from(shops)
    .innerJoin(shopSettings, eq(shopSettings.shopId, shops.id))
    .where(eq(shops.id, shopId))
    .limit(1);
  if (!row) throw notFound("Shop not found.");

  const owners = ownersForShops(db, [shopId]);
  const [[bookingCounts], [staffCounts], ownerMap] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        upcoming: sql<number>`count(*) filter (where ${bookings.startsAt} >= now() and ${bookings.status} in ('pending','confirmed'))::int`,
        appointments: sql<number>`count(*) filter (where ${bookings.source} = 'online')::int`,
        appointmentsCompleted: sql<number>`count(*) filter (where ${bookings.source} = 'online' and ${bookings.status} = 'completed')::int`,
        walkIns: sql<number>`count(*) filter (where ${bookings.source} in ('walk_in','manual'))::int`,
        walkInsCompleted: sql<number>`count(*) filter (where ${bookings.source} in ('walk_in','manual') and ${bookings.status} = 'completed')::int`,
      })
      .from(bookings)
      .where(eq(bookings.shopId, shopId)),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(staff)
      .where(eq(staff.shopId, shopId)),
    owners,
  ]);

  return {
    shop: row.shop,
    settings: row.settings,
    ownerEmail: ownerMap.get(shopId)?.email ?? null,
    ownerName: ownerMap.get(shopId)?.name ?? null,
    bookingCount: Number(bookingCounts?.total ?? 0),
    upcomingCount: Number(bookingCounts?.upcoming ?? 0),
    staffCount: Number(staffCounts?.total ?? 0),
    appointmentCount: Number(bookingCounts?.appointments ?? 0),
    appointmentCompleted: Number(bookingCounts?.appointmentsCompleted ?? 0),
    walkInCount: Number(bookingCounts?.walkIns ?? 0),
    walkInCompleted: Number(bookingCounts?.walkInsCompleted ?? 0),
  };
}

export async function findProfileByEmail(
  db: DbClient,
  email: string,
): Promise<ProfileRow | null> {
  const [row] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, email.toLowerCase()))
    .limit(1);
  return row ?? null;
}

export async function createAdminShop(
  db: DbClient,
  input: AdminShopCreateInput,
  owner: ProfileRow,
  options: { status?: ShopStatus } = {},
): Promise<Shop> {
  const [existing] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(eq(shops.slug, input.slug))
    .limit(1);
  if (existing) {
    throw conflict("conflict", "That booking link is already taken.");
  }

  return db.transaction(async (tx) => {
    const [shop] = await tx
      .insert(shops)
      .values({
        slug: input.slug,
        name: input.name,
        status: options.status ?? "active",
        timezone: input.timezone ?? "Asia/Colombo",
        currency: input.currency ?? "LKR",
        phone: input.phone ?? null,
        city: input.city ?? null,
        addressLine: input.addressLine ?? null,
      })
      .returning();
    if (!shop) throw new Error("Failed to create shop");

    await tx.insert(shopSettings).values({
      shopId: shop.id,
      appointmentFeeCents: input.appointmentFeeCents ?? 0,
    });

    const [member] = await tx
      .insert(shopMembers)
      .values({
        shopId: shop.id,
        userId: owner.id,
        role: "owner",
      })
      .returning();
    if (!member) throw new Error("Failed to attach owner");

    await tx.insert(staff).values({
      shopId: shop.id,
      memberId: member.id,
      displayName: owner.fullName ?? input.name,
      sortOrder: 0,
    });

    return shop;
  });
}

export async function setShopStatus(
  db: DbClient,
  shopId: string,
  status: ShopStatus,
  reason?: string,
): Promise<Shop> {
  const [updated] = await db
    .update(shops)
    .set({
      status,
      suspendedAt: status === "suspended" ? new Date() : null,
      suspendedReason: status === "suspended" ? (reason ?? null) : null,
      updatedAt: new Date(),
    })
    .where(eq(shops.id, shopId))
    .returning();
  if (!updated) throw notFound("Shop not found.");
  return updated;
}

export type AdminStats = {
  shops: number;
  activeShops: number;
  suspendedShops: number;
  pendingShops: number;
  bookingsToday: number;
  bookingsUpcoming: number;
};

export async function getAdminStats(db: DbClient): Promise<AdminStats> {
  const timeZone = "Asia/Colombo";
  const today = localDateOf(new Date(), timeZone);
  const dayStart = startOfLocalDayUtc(today, timeZone);
  const dayEnd = endOfLocalDayUtc(today, timeZone);

  const [shopCounts, todayBookingsRows, upcomingRows] = await Promise.all([
    db
      .select({ status: shops.status, total: count() })
      .from(shops)
      .groupBy(shops.status),
    db
      .select({ total: count() })
      .from(bookings)
      .where(and(gte(bookings.startsAt, dayStart), lt(bookings.startsAt, dayEnd))),
    db
      .select({ total: count() })
      .from(bookings)
      .where(
        and(
          gte(bookings.startsAt, dayEnd),
          inArray(bookings.status, ["pending", "confirmed"]),
        ),
      ),
  ]);

  const byStatus = new Map(
    shopCounts.map((row) => [row.status, Number(row.total)]),
  );
  const [todayBookings] = todayBookingsRows;
  const [upcoming] = upcomingRows;

  const activeShops = byStatus.get("active") ?? 0;
  const suspendedShops = byStatus.get("suspended") ?? 0;
  const pendingShops = byStatus.get("pending") ?? 0;

  return {
    shops: activeShops + suspendedShops + pendingShops,
    activeShops,
    suspendedShops,
    pendingShops,
    bookingsToday: Number(todayBookings?.total ?? 0),
    bookingsUpcoming: Number(upcoming?.total ?? 0),
  };
}
