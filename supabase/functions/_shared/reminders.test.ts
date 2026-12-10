import { describe, expect, it } from "vitest";
import { classifyReminder, reminderMessage, REMINDER_WINDOWS } from "./reminders";

const NOW = Date.parse("2026-12-11T09:00:00.000Z");
const minutesFromNow = (minutes: number) =>
  new Date(NOW + minutes * 60_000).toISOString();

describe("classifyReminder", () => {
  it("fires the hour reminder inside 45–75 minutes", () => {
    expect(classifyReminder(minutesFromNow(45), NOW)).toBe("hour_before");
    expect(classifyReminder(minutesFromNow(60), NOW)).toBe("hour_before");
    expect(classifyReminder(minutesFromNow(75), NOW)).toBe("hour_before");
  });

  it("ignores appointments outside the hour window", () => {
    expect(classifyReminder(minutesFromNow(44), NOW)).toBeNull();
    expect(classifyReminder(minutesFromNow(76), NOW)).toBeNull();
    expect(classifyReminder(minutesFromNow(0), NOW)).toBeNull();
    expect(classifyReminder(minutesFromNow(-30), NOW)).toBeNull();
  });

  it("fires the day reminder inside 23h45m–24h15m", () => {
    const day = REMINDER_WINDOWS.day_before;
    expect(classifyReminder(minutesFromNow(day.fromMinutes), NOW)).toBe(
      "day_before",
    );
    expect(classifyReminder(minutesFromNow(day.toMinutes), NOW)).toBe(
      "day_before",
    );
  });

  it("ignores appointments outside the day window", () => {
    expect(
      classifyReminder(minutesFromNow(REMINDER_WINDOWS.day_before.fromMinutes - 1), NOW),
    ).toBeNull();
    expect(
      classifyReminder(minutesFromNow(REMINDER_WINDOWS.day_before.toMinutes + 1), NOW),
    ).toBeNull();
    expect(classifyReminder(minutesFromNow(12 * 60), NOW)).toBeNull();
  });

  it("accepts Date and ISO strings and rejects invalid input", () => {
    expect(classifyReminder(new Date(NOW + 60 * 60_000), NOW)).toBe(
      "hour_before",
    );
    expect(classifyReminder("not-a-date", NOW)).toBeNull();
  });
});

describe("reminderMessage", () => {
  /* 2026-12-12T04:30:00Z is 10:00 AM in Asia/Colombo (+05:30). */
  const startsAt = "2026-12-12T04:30:00.000Z";

  it("renders the day-before reminder with shop name and local time", () => {
    const message = reminderMessage(
      "day_before",
      startsAt,
      "Asia/Colombo",
      "Ceylon Fade Studio",
    );
    expect(message.body).toBe("Tomorrow at 10:00 AM · Ceylon Fade Studio");
    expect(message.title).toBe("Appointment tomorrow");
  });

  it("renders the hour-before reminder with shop name and local time", () => {
    const message = reminderMessage(
      "hour_before",
      startsAt,
      "Asia/Colombo",
      "Ceylon Fade Studio",
    );
    expect(message.body).toBe("In 1 hour at 10:00 AM · Ceylon Fade Studio");
    expect(message.title).toBe("Appointment in 1 hour");
  });

  it("falls back to Asia/Colombo for an unknown timezone", () => {
    const message = reminderMessage(
      "day_before",
      startsAt,
      "Not/AZone",
      "Ceylon Fade Studio",
    );
    expect(message.body).toContain("10:00 AM");
  });
});
