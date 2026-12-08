import { minutesToTime, timeToMinutes } from "../../../lib/format";

export const days = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
  { value: 7, label: "Sunday", short: "Sun" },
];

export type Window = { start: string; end: string };
export type Schedule = Record<number, Window[]>;

export const closedSchedule = (): Schedule => ({
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
  6: [],
  7: [],
});

export function scheduleFromHours(
  hours: { weekday: number; startMinute: number; endMinute: number }[],
): Schedule {
  const next = closedSchedule();
  for (const window of hours) {
    const list = next[window.weekday] ?? [];
    list.push({
      start: minutesToTime(window.startMinute),
      end: minutesToTime(window.endMinute),
    });
    next[window.weekday] = list;
  }
  return next;
}

/** Flattens the editable schedule into the API's window payload. */
export function windowsFromSchedule(schedule: Schedule) {
  const windows = days.flatMap((day) =>
    (schedule[day.value] ?? []).map((window) => ({
      weekday: day.value,
      startMinute: timeToMinutes(window.start),
      endMinute: timeToMinutes(window.end),
    })),
  );
  for (const window of windows) {
    if (window.startMinute >= window.endMinute) {
      throw new Error("Each window needs an end time after its start time.");
    }
  }
  return windows;
}
