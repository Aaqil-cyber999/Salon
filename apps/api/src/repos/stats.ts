import { and, eq, gte, lt, sql } from "drizzle-orm";
import { bookings, type DbClient } from "@barberbook/db";
import {
  addLocalDays,
  endOfLocalDayUtc,
  isoWeekdayOf,
  localDateOf,
  startOfLocalDayUtc,
} from "@barberbook/shared";

export type StatsRange = "today" | "week" | "month";

export type ShopStats = {
  range: StatsRange;
  from: string;
  to: string;
  total: number;
  pending: number;
  confirmed: number;
  arrived: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  rejected: number;
  noShow: number;
  collectedRevenueCents: number;
};

function rangeDates(range: StatsRange, timeZone: string): {
  from: string;
  to: string;
} {
  const today = localDateOf(new Date(), timeZone);
  if (range === "week") {
    const weekday = isoWeekdayOf(today);
    return { from: addLocalDays(today, 1 - weekday), to: today };
  }
  if (range === "month") {
    return { from: `${today.slice(0, 8)}01`, to: today };
  }
  return { from: today, to: today };
}

export async function getShopStats(
  db: DbClient,
  shopId: string,
  range: StatsRange,
  timeZone: string,
): Promise<ShopStats> {
  const { from, to } = rangeDates(range, timeZone);
  const fromInstant = startOfLocalDayUtc(from, timeZone);
  const toInstant = endOfLocalDayUtc(to, timeZone);

  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      pending: sql<number>`count(*) filter (where ${bookings.status} = 'pending')::int`,
      confirmed: sql<number>`count(*) filter (where ${bookings.status} = 'confirmed')::int`,
      arrived: sql<number>`count(*) filter (where ${bookings.status} = 'arrived')::int`,
      inProgress: sql<number>`count(*) filter (where ${bookings.status} = 'in_progress')::int`,
      completed: sql<number>`count(*) filter (where ${bookings.status} = 'completed')::int`,
      cancelled: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')::int`,
      rejected: sql<number>`count(*) filter (where ${bookings.status} = 'rejected')::int`,
      noShow: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')::int`,
      collectedRevenueCents: sql<number>`coalesce(sum(case when ${bookings.status} = 'completed' then coalesce(${bookings.chargeCents}, ${bookings.totalCents}) + ${bookings.tipCents} else 0 end), 0)::int`,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.shopId, shopId),
        gte(bookings.startsAt, fromInstant),
        lt(bookings.startsAt, toInstant),
      ),
    );

  return {
    range,
    from,
    to,
    total: Number(row?.total ?? 0),
    pending: Number(row?.pending ?? 0),
    confirmed: Number(row?.confirmed ?? 0),
    arrived: Number(row?.arrived ?? 0),
    inProgress: Number(row?.inProgress ?? 0),
    completed: Number(row?.completed ?? 0),
    cancelled: Number(row?.cancelled ?? 0),
    rejected: Number(row?.rejected ?? 0),
    noShow: Number(row?.noShow ?? 0),
    collectedRevenueCents: Number(row?.collectedRevenueCents ?? 0),
  };
}
