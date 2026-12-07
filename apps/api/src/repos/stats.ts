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
  estimatedRevenueCents: number;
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

  const rows = await db
    .select({
      status: bookings.status,
      total: sql<number>`count(*)::int`,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.shopId, shopId),
        gte(bookings.startsAt, fromInstant),
        lt(bookings.startsAt, toInstant),
      ),
    )
    .groupBy(bookings.status);

  const counts = new Map(rows.map((row) => [row.status, Number(row.total)]));

  const [revenue] = await db
    .select({
      cents: sql<number>`coalesce(sum(case when ${bookings.status} in ('pending','confirmed','arrived','in_progress','completed') then ${bookings.totalCents} else 0 end), 0)::int`,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.shopId, shopId),
        gte(bookings.startsAt, fromInstant),
        lt(bookings.startsAt, toInstant),
      ),
    );

  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);

  return {
    range,
    from,
    to,
    total,
    pending: counts.get("pending") ?? 0,
    confirmed: counts.get("confirmed") ?? 0,
    arrived: counts.get("arrived") ?? 0,
    inProgress: counts.get("in_progress") ?? 0,
    completed: counts.get("completed") ?? 0,
    cancelled: counts.get("cancelled") ?? 0,
    rejected: counts.get("rejected") ?? 0,
    noShow: counts.get("no_show") ?? 0,
    estimatedRevenueCents: Number(revenue?.cents ?? 0),
  };
}
