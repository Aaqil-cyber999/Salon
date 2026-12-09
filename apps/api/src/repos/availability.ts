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
  type ShopClosureRow,
} from "@barberbook/db";
import {
  ACTIVE_BOOKING_STATUSES,
  addLocalDays,
  endOfLocalDayUtc,
  generateSlots,
  isoWeekdayOf,
  localDateOf,
  startOfLocalDayUtc,
  type AvailabilitySlot,
  type BarberAvailability,
  type DailyWindow,
} from "@barberbook/shared";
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
  // One round trip: join each eligible barber's own weekly hours. The hours
  // used to be a second query issued after this one, doubling availability
  // latency on high-latency links (e.g. a Colombo client hitting a Tokyo DB).
  const rows = await db
    .select({
      id: staff.id,
      sortOrder: staff.sortOrder,
      displayName: staff.displayName,
      weekday: workingHours.weekday,
      startMinute: workingHours.startMinute,
      endMinute: workingHours.endMinute,
    })
    .from(staff)
    .innerJoin(
      staffServices,
      and(
        eq(staffServices.shopId, staff.shopId),
        eq(staffServices.staffId, staff.id),
      ),
    )
    .leftJoin(
      workingHours,
      and(
        eq(workingHours.shopId, staff.shopId),
        eq(workingHours.staffId, staff.id),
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

  const byStaff = new Map<string, LoadedBarber>();
  for (const row of rows) {
    let barber = byStaff.get(row.id);
    if (!barber) {
      barber = { id: row.id, sortOrder: row.sortOrder, windows: [] };
      byStaff.set(row.id, barber);
    }
    if (
      row.weekday !== null &&
      row.startMinute !== null &&
      row.endMinute !== null
    ) {
      barber.windows.push({
        weekday: row.weekday,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
      });
    }
  }
  return [...byStaff.values()];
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

type WindowRows = {
  service: ServiceRow;
  barbers: LoadedBarber[];
  shopWindows: DailyWindow[];
  closuresRaw: ShopClosureRow[];
  timeBlocks: Array<{ staffId: string; startMs: number; endMs: number }>;
  bookings: Array<{
    staffId: string;
    startMs: number;
    endMs: number;
    occupiesUntilMs: number;
  }>;
};

/**
 * Runs every availability query in one parallel batch. The old code ran them
 * in up to five sequential stages; on a high-latency database link (for
 * example a Colombo client against a Tokyo Supabase project) each extra stage
 * added a full network round trip to the slot response.
 */
async function loadWindow(
  db: DbClient,
  shopId: string,
  serviceId: string,
  requestedStaffId: string | null | undefined,
  fromInstant: Date,
  toInstant: Date,
  fromDate: string,
  toDateExclusive: string,
  excludeBookingId?: string | null,
): Promise<WindowRows> {
  const [service, barbers, shopWindows, closuresRaw, blocks, bookingRows] =
    await Promise.all([
      loadService(db, shopId, serviceId),
      loadBarbers(db, shopId, serviceId, requestedStaffId),
      loadShopWindows(db, shopId),
      db
        .select()
        .from(shopClosures)
        .where(
          and(
            eq(shopClosures.shopId, shopId),
            lt(shopClosures.startsOn, toDateExclusive),
            gte(shopClosures.endsOn, fromDate),
          ),
        ),
      db
        .select()
        .from(timeBlocks)
        .where(
          and(
            eq(timeBlocks.shopId, shopId),
            lt(timeBlocks.startsAt, toInstant),
            gt(timeBlocks.endsAt, fromInstant),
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
            lt(bookings.startsAt, toInstant),
            gt(bookings.occupiesUntil, fromInstant),
            excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
          ),
        ),
    ]);

  return {
    service,
    barbers,
    shopWindows,
    closuresRaw,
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

function toDayData(rows: WindowRows): DayData {
  return {
    service: rows.service,
    barbers: withOwnSchedule(rows.barbers),
    shopWindows: rows.shopWindows,
    closures: rows.closuresRaw.map((row) => ({ staffId: row.staffId })),
    timeBlocks: rows.timeBlocks,
    bookings: rows.bookings,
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
  const dayStart = startOfLocalDayUtc(date, shop.timezone);
  const dayEnd = endOfLocalDayUtc(date, shop.timezone);
  const rows = await loadWindow(
    db,
    shop.id,
    serviceId,
    requestedStaffId,
    dayStart,
    dayEnd,
    date,
    addLocalDays(date, 1),
    excludeBookingId,
  );
  const data = toDayData(rows);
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
    service: rows.service,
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

  const monthStart = `${month}-01`;
  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  const nextMonthStart =
    monthNumber === 12
      ? `${year + 1}-01-01`
      : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
  const monthLastDate = addLocalDays(nextMonthStart, -1);

  const rows = await loadWindow(
    db,
    shop.id,
    serviceId,
    requestedStaffId,
    startOfLocalDayUtc(monthStart, shop.timezone),
    endOfLocalDayUtc(monthLastDate, shop.timezone),
    monthStart,
    nextMonthStart,
  );
  if (rows.barbers.length === 0) return [];

  const shopWindowList: DailyWindow[] = rows.shopWindows;
  const barberSchedules = withOwnSchedule(rows.barbers);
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
      durationMinutes: rows.service.durationMinutes,
      shopWindows: shopWindowList,
      barbers: barberSchedules,
      closures: rows.closuresRaw
        .filter(
          (closure) => closure.startsOn <= cursor && closure.endsOn >= cursor,
        )
        .map((closure) => ({ staffId: closure.staffId })),
      timeBlocks: rows.timeBlocks,
      bookings: rows.bookings,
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
  const rows = await loadWindow(
    db,
    shop.id,
    serviceId,
    requestedStaffId,
    startOfLocalDayUtc(date, shop.timezone),
    endOfLocalDayUtc(date, shop.timezone),
    date,
    addLocalDays(date, 1),
    excludeBookingId,
  );
  if (rows.barbers.length === 0) {
    throw conflict(
      "slot_unavailable",
      "That barber does not offer this service.",
    );
  }
  const data = toDayData(rows);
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
  return { service: rows.service, staffIds: slot.staffIds };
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
