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

/** Runs of consecutive days (1 = Monday … 7 = Sunday) that share the same
 * hours, so Mon–Sat can be shown as one row instead of six. */
export function groupedOpeningHours(
  workingHours: PublicWorkingHour[],
): Array<{ from: number; to: number; hours: string }> {
  const groups: Array<{ from: number; to: number; hours: string }> = [];
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const hours = windowsFor(workingHours, weekday);
    const last = groups[groups.length - 1];
    if (last && last.hours === hours) last.to = weekday;
    else groups.push({ from: weekday, to: weekday, hours });
  }
  return groups;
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
