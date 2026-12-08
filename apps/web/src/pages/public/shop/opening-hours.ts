import type { PublicWorkingHour } from "@barberbook/shared";
import { minutesToTime } from "../../../lib/format";

export const weekdayNames = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

function windowsFor(workingHours: PublicWorkingHour[], weekday: number): string {
  const windows = workingHours.filter((entry) => entry.weekday === weekday);
  return windows
    .map(
      (entry) =>
        `${minutesToTime(entry.startMinute)}–${minutesToTime(entry.endMinute)}`,
    )
    .join(", ");
}

export function openingHoursLabel(
  workingHours: PublicWorkingHour[],
  weekday: number,
): string {
  const windows = windowsFor(workingHours, weekday);
  if (windows) return windows;
  return workingHours.length ? "Closed" : "Not listed";
}

export function todayHoursLabel(
  workingHours: PublicWorkingHour[],
  timeZone: string,
): string {
  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone,
  }).format(new Date());
  const weekday = weekdayNames.indexOf(today as (typeof weekdayNames)[number]) + 1;
  if (weekday < 1) return workingHours.length ? "Hours not listed" : "Not listed";
  const windows = windowsFor(workingHours, weekday);
  if (windows) return windows;
  return workingHours.length ? "Closed today" : "Hours not listed";
}
