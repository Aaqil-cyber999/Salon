/* Pure reminder-window maths shared by the booking-push Edge Function and its
 * tests. Appointment start times are UTC instants; the message clock time is
 * rendered in the shop's own timezone. */

export type ReminderKind = "day_before" | "hour_before" | "custom";

const MINUTE_MS = 60_000;

/* Cron runs every 5 minutes; the ±15-minute day window and ±15-minute hour
 * window give each reminder at least two attempts if a tick is delayed. */
export const REMINDER_WINDOWS: Record<
  ReminderKind,
  { fromMinutes: number; toMinutes: number }
> = {
  hour_before: { fromMinutes: 45, toMinutes: 75 },
  day_before: { fromMinutes: 23 * 60 + 45, toMinutes: 24 * 60 + 15 },
  custom: { fromMinutes: 0, toMinutes: 0 },
};

export function classifyReminder(
  startsAt: string | Date,
  now: Date | number = new Date(),
): ReminderKind | null {
  const startMs =
    typeof startsAt === "string"
      ? Date.parse(startsAt)
      : startsAt.getTime();
  if (!Number.isFinite(startMs)) return null;

  const nowMs = typeof now === "number" ? now : now.getTime();
  const minutes = (startMs - nowMs) / MINUTE_MS;

  if (
    minutes >= REMINDER_WINDOWS.hour_before.fromMinutes &&
    minutes <= REMINDER_WINDOWS.hour_before.toMinutes
  ) {
    return "hour_before";
  }
  if (
    minutes >= REMINDER_WINDOWS.day_before.fromMinutes &&
    minutes <= REMINDER_WINDOWS.day_before.toMinutes
  ) {
    return "day_before";
  }
  return null;
}

/** Checks whether a booking is within the custom reminder window. */
export function isCustomReminderDue(
  startsAt: string | Date,
  reminderMinutes: number,
  now: Date | number = new Date(),
): boolean {
  const startMs =
    typeof startsAt === "string"
      ? Date.parse(startsAt)
      : startsAt.getTime();
  if (!Number.isFinite(startMs)) return false;

  const nowMs = typeof now === "number" ? now : now.getTime();
  const minutesUntil = (startMs - nowMs) / MINUTE_MS;

  const windowBefore = reminderMinutes - 5;
  const windowAfter = reminderMinutes + 10;

  return minutesUntil >= windowBefore && minutesUntil <= windowAfter;
}

function clockLabel(startsAt: string | Date, timeZone: string): string {
  const date = typeof startsAt === "string" ? new Date(startsAt) : startsAt;
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Colombo",
    }).format(date);
  }
}

export function reminderMessage(
  kind: ReminderKind,
  startsAt: string | Date,
  timeZone: string,
  shopName: string,
  reminderMinutes?: number,
): { title: string; body: string; tag: string } {
  const time = clockLabel(startsAt, timeZone);
  if (kind === "day_before") {
    return {
      title: "Appointment tomorrow",
      body: `Tomorrow at ${time} · ${shopName}`,
      tag: `day-before-${time}`,
    };
  }
  if (kind === "custom" && reminderMinutes) {
    const label =
      reminderMinutes >= 60
        ? `${reminderMinutes / 60} hour${reminderMinutes > 60 ? "s" : ""}`
        : `${reminderMinutes} minutes`;
    return {
      title: `Appointment in ${label}`,
      body: `At ${time} · ${shopName}`,
      tag: `custom-${reminderMinutes}-${time}`,
    };
  }
  return {
    title: "Appointment in 1 hour",
    body: `In 1 hour at ${time} · ${shopName}`,
    tag: `hour-before-${time}`,
  };
}
