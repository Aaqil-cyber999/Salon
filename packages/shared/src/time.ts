import { addDays, format, parse } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { DEFAULT_TIMEZONE } from "./constants";

export type LocalDate = string; // YYYY-MM-DD
export type Instant = Date;

const DATE_FORMAT = "yyyy-MM-dd";
const MINUTE_MS = 60_000;

/** The local calendar date (YYYY-MM-DD) of an instant in a timezone. */
export function localDateOf(instant: Date, timeZone = DEFAULT_TIMEZONE): LocalDate {
  return formatInTimeZone(instant, timeZone, DATE_FORMAT);
}

/** Local wall-clock time (HH:mm) of an instant in a timezone. */
export function localTimeOf(instant: Date, timeZone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(instant, timeZone, "HH:mm");
}

/**
 * Converts a local date + minutes-from-local-midnight into a UTC instant.
 * Asia/Colombo has no DST, but the helper is timezone-correct for any zone
 * whose offset does not change at midnight.
 */
export function localDateToUtc(
  date: LocalDate,
  minuteOfDay: number,
  timeZone = DEFAULT_TIMEZONE,
): Date {
  const midnight = fromZonedTime(`${date}T00:00:00`, timeZone);
  return new Date(midnight.getTime() + minuteOfDay * MINUTE_MS);
}

/** Adds calendar days to a YYYY-MM-DD string without timezone drift. */
export function addLocalDays(date: LocalDate, days: number): LocalDate {
  const parsed = parse(date, DATE_FORMAT, new Date(Date.UTC(2000, 0, 1)));
  return format(addDays(parsed, days), DATE_FORMAT);
}

/** Whole calendar days between two YYYY-MM-DD strings (b - a). */
export function localDayDiff(a: LocalDate, b: LocalDate): number {
  const start = Date.parse(`${a}T00:00:00Z`);
  const end = Date.parse(`${b}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

/** ISO-8601 weekday, 1 = Monday ... 7 = Sunday. */
export function isoWeekdayOf(date: LocalDate): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return day === 0 ? 7 : day;
}

export function isValidLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parse(value, DATE_FORMAT, new Date(Date.UTC(2000, 0, 1)));
  return format(parsed, DATE_FORMAT) === value;
}

export function startOfLocalDayUtc(
  date: LocalDate,
  timeZone = DEFAULT_TIMEZONE,
): Date {
  return localDateToUtc(date, 0, timeZone);
}

export function endOfLocalDayUtc(
  date: LocalDate,
  timeZone = DEFAULT_TIMEZONE,
): Date {
  return localDateToUtc(date, 1440, timeZone);
}

/** Formats an instant for a shop audience, e.g. "Sat 14 Feb, 9:30 AM". */
export function formatBookingDateTime(
  instant: Date | string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return formatInTimeZone(date, timeZone, "EEE d MMM, h:mm a");
}

export function formatBookingDate(
  instant: Date | string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return formatInTimeZone(date, timeZone, "EEEE d MMMM yyyy");
}

export function formatBookingTime(
  instant: Date | string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return formatInTimeZone(date, timeZone, "h:mm a");
}

export function formatMinutesAsTime(minutes: number): string {
  const safe = Math.max(0, Math.min(1440, Math.round(minutes)));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${String(mins).padStart(2, "0")} ${suffix}`;
}

export function parseTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match || !match[1] || !match[2]) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 24 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

export function minutesToTimeInput(minutes: number): string {
  const safe = Math.max(0, Math.min(1440, Math.round(minutes)));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (safe === 1440) return "24:00";
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}
