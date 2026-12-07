import {
  addLocalDays,
  isoWeekdayOf,
  localDateOf,
  localDateToUtc,
} from "@barberbook/shared";

/** A daily working window expressed in minutes from local midnight. */
export type DailyWindow = {
  weekday: number;
  startMinute: number;
  endMinute: number;
};

export type BarberAvailability = {
  id: string;
  sortOrder: number;
  /** The barber's own weekly rows. Empty + hasOwnSchedule=false means inherit. */
  windows: DailyWindow[];
  hasOwnSchedule: boolean;
};

export type BusyRange = { startMs: number; endMs: number };

export type AvailabilitySettings = {
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  bufferMinutes: number;
};

export type AvailabilityInput = {
  timeZone: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  now: Date;
  settings: AvailabilitySettings;
  durationMinutes: number;
  shopWindows: DailyWindow[];
  barbers: BarberAvailability[];
  /** Closures that cover the requested date (staffId null = whole shop). */
  closures: Array<{ staffId: string | null }>;
  timeBlocks: Array<{ staffId: string; startMs: number; endMs: number }>;
  bookings: Array<{
    staffId: string;
    startMs: number;
    endMs: number;
    occupiesUntilMs: number;
  }>;
  requestedStaffId?: string | null;
};

export type GeneratedSlot = {
  startMs: number;
  staffIds: string[];
};

const MINUTE_MS = 60_000;

/**
 * Pure slot generator. No database access, no clock access (caller passes
 * `now`), so the whole calendar logic can be unit tested exhaustively.
 */
export function generateSlots(input: AvailabilityInput): GeneratedSlot[] {
  const {
    timeZone,
    date,
    now,
    settings,
    durationMinutes,
    shopWindows,
    barbers,
    closures,
    timeBlocks,
    bookings,
    requestedStaffId,
  } = input;

  const today = localDateOf(now, timeZone);
  if (date < today) return [];
  const lastBookableDate = addLocalDays(today, settings.maxAdvanceDays);
  if (date > lastBookableDate) return [];

  if (shopWindows.length === 0) return [];
  if (closures.some((closure) => closure.staffId === null)) return [];

  const weekday = isoWeekdayOf(date);
  const shopForDay = shopWindows.filter((window) => window.weekday === weekday);
  if (shopForDay.length === 0) return [];

  const stepMs = settings.slotIntervalMinutes * MINUTE_MS;
  const serviceMs = durationMinutes * MINUTE_MS;
  const occupiedMs = (durationMinutes + settings.bufferMinutes) * MINUTE_MS;
  const earliestMs = now.getTime() + settings.minNoticeMinutes * MINUTE_MS;

  const byStart = new Map<number, Set<string>>();

  const candidates = requestedStaffId
    ? barbers.filter((barber) => barber.id === requestedStaffId)
    : barbers;

  for (const barber of candidates) {
    if (closures.some((closure) => closure.staffId === barber.id)) continue;

    const barberForDay = barber.windows.filter(
      (window) => window.weekday === weekday,
    );
    const windows = barber.hasOwnSchedule
      ? intersectWindows(shopForDay, barberForDay)
      : shopForDay;

    const workRanges = mergeRanges(
      windows.map((window) => ({
        startMs: localDateToUtc(date, window.startMinute, timeZone).getTime(),
        endMs: localDateToUtc(date, window.endMinute, timeZone).getTime(),
      })),
    );

    const busyRanges = mergeRanges([
      ...timeBlocks
        .filter((block) => block.staffId === barber.id)
        .map((block) => ({ startMs: block.startMs, endMs: block.endMs })),
      ...bookings
        .filter((booking) => booking.staffId === barber.id)
        .map((booking) => ({
          startMs: booking.startMs,
          endMs: booking.occupiesUntilMs,
        })),
    ]);

    const freeRanges = subtractRanges(workRanges, busyRanges);

    for (const range of freeRanges) {
      let cursor = range.startMs;
      if (cursor < earliestMs) {
        const delta = earliestMs - cursor;
        cursor += Math.ceil(delta / stepMs) * stepMs;
      }
      while (cursor + occupiedMs <= range.endMs) {
        const existing = byStart.get(cursor);
        if (existing) {
          existing.add(barber.id);
        } else {
          byStart.set(cursor, new Set([barber.id]));
        }
        cursor += stepMs;
      }
    }
  }

  return [...byStart.entries()]
    .map(([startMs, staffIds]) => ({
      startMs,
      staffIds: [...staffIds].sort(),
    }))
    .sort((a, b) => a.startMs - b.startMs);
}

/**
 * Whether a booking starting at `startMs` fits a free range. Exported for
 * the create/reschedule paths, which re-check the exact start.
 */
export function fitsInFreeRange(
  freeRanges: BusyRange[],
  startMs: number,
  durationMinutes: number,
  bufferMinutes: number,
): boolean {
  const needed = (durationMinutes + bufferMinutes) * MINUTE_MS;
  return freeRanges.some(
    (range) => startMs >= range.startMs && startMs + needed <= range.endMs,
  );
}

/** Intersection of two sets of daily windows (e.g. shop ∩ barber). */
export function intersectWindows(
  a: DailyWindow[],
  b: DailyWindow[],
): DailyWindow[] {
  const result: DailyWindow[] = [];
  for (const left of a) {
    for (const right of b) {
      if (left.weekday !== right.weekday) continue;
      const startMinute = Math.max(left.startMinute, right.startMinute);
      const endMinute = Math.min(left.endMinute, right.endMinute);
      if (startMinute < endMinute) {
        result.push({ weekday: left.weekday, startMinute, endMinute });
      }
    }
  }
  return result.sort(
    (x, y) => x.weekday - y.weekday || x.startMinute - y.startMinute,
  );
}

export function mergeRanges(ranges: BusyRange[]): BusyRange[] {
  const sorted = [...ranges]
    .filter((range) => range.endMs > range.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const merged: BusyRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, range.endMs);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/** free = work minus busy (half-open intervals). */
export function subtractRanges(
  work: BusyRange[],
  busy: BusyRange[],
): BusyRange[] {
  let free = work.map((range) => ({ ...range }));
  for (const blocker of busy) {
    const next: BusyRange[] = [];
    for (const range of free) {
      if (blocker.endMs <= range.startMs || blocker.startMs >= range.endMs) {
        next.push(range);
        continue;
      }
      if (blocker.startMs > range.startMs) {
        next.push({ startMs: range.startMs, endMs: blocker.startMs });
      }
      if (blocker.endMs < range.endMs) {
        next.push({ startMs: blocker.endMs, endMs: range.endMs });
      }
    }
    free = next;
  }
  return free.filter((range) => range.endMs > range.startMs);
}
