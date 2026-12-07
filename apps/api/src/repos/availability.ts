import { and, eq, gt, gte, inArray, isNull, lt, ne } from "drizzle-orm";
import {
  bookings,
  services,
  shopClosures,
  staff,
  staffServices,
  timeBlocks,
  workingHours,
  type DbClient,
  type ServiceRow,
} from "@barberbook/db";
import {
  ACTIVE_BOOKING_STATUSES,
  addLocalDays,
  endOfLocalDayUtc,
  isoWeekdayOf,
  localDateOf,
  startOfLocalDayUtc,
  type AvailabilitySlot,
} from "@barberbook/shared";
import {
  generateSlots,
  type BarberAvailability,
  type DailyWindow,
} from "../domain/availability";
import { conflict, notFound } from "../errors";
import type { ShopWithSettings } from "./shop";

type LoadedBarber = {
  id: string;
  sortOrder: number;
  windows: DailyWindow[];
};

export type DayData = {
  service: ServiceRow;
  barbers: BarberAvailability[];
  shopWindows: DailyWindow[];
  closures: Array<{ staffId: string | null }>;
  timeBlocks: Array<{ staffId: string; startMs: number; endMs: number }>;
  bookings: Array<{
    staffId: string;
    startMs: number;
    endMs: number;
    occupiesUntilMs: number;
  }>;
};

function withOwnSchedule(barbers: LoadedBarber[]): BarberAvailability[] {
  return barbers.map((barber) => ({
    id: barber.id,
    sortOrder: barber.sortOrder,
    windows: barber.windows,
    hasOwnSchedule: barber.windows.length > 0,
  }));
}

async function loadBarbers(
  db: DbClient,
  shopId: string,
  serviceId: string,
  requestedStaffId?: string | null,
): Promise<LoadedBarber[]> {
  const rows = await db
    .select({
      id: staff.id,
      sortOrder: staff.sortOrder,
      displayName: staff.displayName,
    })
    .from(staff)
    .innerJoin(
      staffServices,
      and(
        eq(staffServices.shopId, staff.shopId),
        eq(staffServices.staffId, staff.id),
      ),
    )
    .where(
      and(
        eq(staff.shopId, shopId),
        eq(staff.isActive, true),
        eq(staffServices.serviceId, serviceId),
        requestedStaffId ? eq(staff.id, requestedStaffId) : undefined,
      ),
    )
    .orderBy(staff.sortOrder, staff.displayName);

  if (rows.length === 0) return [];

  const hours = await db
    .select()
    .from(workingHours)
    .where(
      and(
        eq(workingHours.shopId, shopId),
        inArray(
          workingHours.staffId,
          rows.map((row) => row.id),
        ),
      ),
    );

  const byStaff = new Map<string, DailyWindow[]>();
  for (const row of hours) {
    if (!row.staffId) continue;
    const list = byStaff.get(row.staffId) ?? [];
    list.push({
      weekday: row.weekday,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
    });
    byStaff.set(row.staffId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    sortOrder: row.sortOrder,
    windows: byStaff.get(row.id) ?? [],
  }));
}

async function loadService(
  db: DbClient,
  shopId: string,
  serviceId: string,
): Promise<ServiceRow> {
  const [service] = await db
    .select()
    .from(services)
    .where(
      and(
        eq(services.shopId, shopId),
        eq(services.id, serviceId),
        eq(services.isActive, true),
      ),
    )
    .limit(1);
  if (!service) throw notFound("Service not found.");
  return service;
}

async function loadShopWindows(
  db: DbClient,
  shopId: string,
): Promise<DailyWindow[]> {
  const rows = await db
    .select()
    .from(workingHours)
    .where(and(eq(workingHours.shopId, shopId), isNull(workingHours.staffId)));
  return rows.map((row) => ({
    weekday: row.weekday,
    startMinute: row.startMinute,
    endMinute: row.endMinute,
  }));
}

async function loadDayData(
  db: DbClient,
  shopId: string,
  timeZone: string,
  service: ServiceRow,
  date: string,
  barbers: LoadedBarber[],
  excludeBookingId?: string | null,
): Promise<DayData> {
  const dayStart = startOfLocalDayUtc(date, timeZone);
  const dayEnd = endOfLocalDayUtc(date, timeZone);

  const [shopWindows, closures, blocks, bookingRows] = await Promise.all([
    loadShopWindows(db, shopId),
    db
      .select()
      .from(shopClosures)
      .where(
        and(
          eq(shopClosures.shopId, shopId),
          lt(shopClosures.startsOn, addLocalDays(date, 1)),
          gte(shopClosures.endsOn, date),
        ),
      ),
    db
      .select()
      .from(timeBlocks)
      .where(
        and(
          eq(timeBlocks.shopId, shopId),
          lt(timeBlocks.startsAt, dayEnd),
          gt(timeBlocks.endsAt, dayStart),
        ),
      ),
    db
      .select({
        staffId: bookings.staffId,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        occupiesUntil: bookings.occupiesUntil,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.shopId, shopId),
          inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          lt(bookings.startsAt, dayEnd),
          gt(bookings.occupiesUntil, dayStart),
          excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
        ),
      ),
  ]);

  return {
    service,
    barbers: withOwnSchedule(barbers),
    shopWindows,
    closures: closures.map((row) => ({ staffId: row.staffId })),
    timeBlocks: blocks.map((row) => ({
      staffId: row.staffId,
      startMs: row.startsAt.getTime(),
      endMs: row.endsAt.getTime(),
    })),
    bookings: bookingRows.map((row) => ({
      staffId: row.staffId,
      startMs: row.startsAt.getTime(),
      endMs: row.endsAt.getTime(),
      occupiesUntilMs: row.occupiesUntil.getTime(),
    })),
  };
}

function generateFromData(
  shopWithSettings: ShopWithSettings,
  data: DayData,
  date: string,
  requestedStaffId?: string | null,
) {
  const { shop, settings } = shopWithSettings;
  return generateSlots({
    timeZone: shop.timezone,
    date,
    now: new Date(),
    settings: {
      slotIntervalMinutes: settings.slotIntervalMinutes,
      minNoticeMinutes: settings.minNoticeMinutes,
      maxAdvanceDays: settings.maxAdvanceDays,
      bufferMinutes: settings.bufferMinutes,
    },
    durationMinutes: data.service.durationMinutes,
    shopWindows: data.shopWindows,
    barbers: data.barbers,
    closures: data.closures,
    timeBlocks: data.timeBlocks,
    bookings: data.bookings,
    requestedStaffId,
  });
}

export async function getDaySlots(
  db: DbClient,
  shopWithSettings: ShopWithSettings,
  serviceId: string,
  date: string,
  requestedStaffId?: string | null,
  excludeBookingId?: string | null,
): Promise<{ slots: AvailabilitySlot[]; service: ServiceRow; data: DayData }> {
  const { shop } = shopWithSettings;
  const service = await loadService(db, shop.id, serviceId);
  const barbers = await loadBarbers(db, shop.id, service.id, requestedStaffId);
  const data = await loadDayData(
    db,
    shop.id,
    shop.timezone,
    service,
    date,
    barbers,
    excludeBookingId,
  );
  const generated = generateFromData(
    shopWithSettings,
    data,
    date,
    requestedStaffId,
  );
  return {
    slots: generated.map((slot) => ({
      startsAt: new Date(slot.startMs).toISOString(),
      staffIds: slot.staffIds,
    })),
    service,
    data,
  };
}

/** Dates in a month that have at least one bookable slot. */
export async function getMonthAvailability(
  db: DbClient,
  shopWithSettings: ShopWithSettings,
  serviceId: string,
  month: string,
  requestedStaffId?: string | null,
): Promise<string[]> {
  const { shop, settings } = shopWithSettings;
  const service = await loadService(db, shop.id, serviceId);
  const barbers = await loadBarbers(db, shop.id, service.id, requestedStaffId);
  if (barbers.length === 0) return [];

  const monthStart = `${month}-01`;
  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const nextMonthStart =
    monthNumber === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
  const monthLastDate = addLocalDays(nextMonthStart, -1);

  const [shopWindows, closures, blocks, bookingRows] = await Promise.all([
    loadShopWindows(db, shop.id),
    db
      .select()
      .from(shopClosures)
      .where(
        and(
          eq(shopClosures.shopId, shop.id),
          lt(shopClosures.startsOn, nextMonthStart),
          gte(shopClosures.endsOn, monthStart),
        ),
      ),
    db
      .select()
      .from(timeBlocks)
      .where(
        and(
          eq(timeBlocks.shopId, shop.id),
          lt(timeBlocks.startsAt, endOfLocalDayUtc(monthLastDate, shop.timezone)),
          gt(timeBlocks.endsAt, startOfLocalDayUtc(monthStart, shop.timezone)),
        ),
      ),
    db
      .select({
        staffId: bookings.staffId,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        occupiesUntil: bookings.occupiesUntil,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.shopId, shop.id),
          inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
          lt(bookings.startsAt, endOfLocalDayUtc(monthLastDate, shop.timezone)),
          gt(bookings.occupiesUntil, startOfLocalDayUtc(monthStart, shop.timezone)),
        ),
      ),
  ]);

  const shopWindowList: DailyWindow[] = shopWindows;
  const barberSchedules = withOwnSchedule(barbers);
  const today = localDateOf(new Date(), shop.timezone);
  const lastBookable = addLocalDays(today, settings.maxAdvanceDays);
  const fromDate = monthStart > today ? monthStart : today;
  const toDate = monthLastDate < lastBookable ? monthLastDate : lastBookable;

  const result: string[] = [];
  let cursor = fromDate;
  while (cursor <= toDate) {
    const generated = generateSlots({
      timeZone: shop.timezone,
      date: cursor,
      now: new Date(),
      settings: {
        slotIntervalMinutes: settings.slotIntervalMinutes,
        minNoticeMinutes: settings.minNoticeMinutes,
        maxAdvanceDays: settings.maxAdvanceDays,
        bufferMinutes: settings.bufferMinutes,
      },
      durationMinutes: service.durationMinutes,
      shopWindows: shopWindowList,
      barbers: barberSchedules,
      closures: closures
        .filter(
          (closure) => closure.startsOn <= cursor && closure.endsOn >= cursor,
        )
        .map((closure) => ({ staffId: closure.staffId })),
      timeBlocks: blocks.map((row) => ({
        staffId: row.staffId,
        startMs: row.startsAt.getTime(),
        endMs: row.endsAt.getTime(),
      })),
      bookings: bookingRows.map((row) => ({
        staffId: row.staffId,
        startMs: row.startsAt.getTime(),
        endMs: row.endsAt.getTime(),
        occupiesUntilMs: row.occupiesUntil.getTime(),
      })),
      requestedStaffId,
    });
    if (generated.length > 0) result.push(cursor);
    cursor = addLocalDays(cursor, 1);
  }

  return result;
}

/**
 * Re-checks an exact start inside a transaction and returns the eligible
 * barber ids. Used by create/reschedule after taking the lock.
 */
export async function assertStartAvailable(
  db: DbClient,
  shopWithSettings: ShopWithSettings,
  serviceId: string,
  startsAt: Date,
  requestedStaffId: string | null,
  excludeBookingId: string | null = null,
): Promise<{ service: ServiceRow; staffIds: string[] }> {
  const { shop } = shopWithSettings;
  const date = localDateOf(startsAt, shop.timezone);
  const service = await loadService(db, shop.id, serviceId);
  const barbers = await loadBarbers(db, shop.id, service.id, requestedStaffId);
  if (barbers.length === 0) {
    throw conflict(
      "slot_unavailable",
      "That barber does not offer this service.",
    );
  }
  const data = await loadDayData(
    db,
    shop.id,
    shop.timezone,
    service,
    date,
    barbers,
    excludeBookingId,
  );
  const generated = generateFromData(
    shopWithSettings,
    data,
    date,
    requestedStaffId,
  );
  const slot = generated.find((entry) => entry.startMs === startsAt.getTime());
  if (!slot) {
    throw conflict(
      "slot_unavailable",
      "That time was just taken. Please pick another slot.",
    );
  }
  return { service, staffIds: slot.staffIds };
}

/** Local minutes-from-midnight for an instant. */
export function localMinutesOfDay(instant: Date, timeZone: string): number {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(instant);
  const [hours, minutes] = formatted.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Whether a wall-clock range sits inside opening hours. Walk-ins ignore the
 * slot grid and minimum notice, but not opening hours unless the owner
 * explicitly confirms it.
 */
export async function isInsideOpeningHours(
  db: DbClient,
  shopId: string,
  timeZone: string,
  staffId: string,
  startsAt: Date,
  endsAt: Date,
): Promise<boolean> {
  const date = localDateOf(startsAt, timeZone);
  const endsDate = localDateOf(new Date(endsAt.getTime() - 1_000), timeZone);
  if (endsDate !== date) return false;

  const weekday = isoWeekdayOf(date);
  const [shopHours, staffHours] = await Promise.all([
    db
      .select()
      .from(workingHours)
      .where(
        and(
          eq(workingHours.shopId, shopId),
          isNull(workingHours.staffId),
          eq(workingHours.weekday, weekday),
        ),
      ),
    db
      .select()
      .from(workingHours)
      .where(
        and(
          eq(workingHours.shopId, shopId),
          eq(workingHours.staffId, staffId),
          eq(workingHours.weekday, weekday),
        ),
      ),
  ]);

  if (shopHours.length === 0) return false;
  const effective = staffHours.length > 0 ? staffHours : shopHours;
  const start = localMinutesOfDay(startsAt, timeZone);
  let end = localMinutesOfDay(endsAt, timeZone);
  if (end === 0) end = 1440;

  return effective.some(
    (window) => start >= window.startMinute && end <= window.endMinute,
  );
}
