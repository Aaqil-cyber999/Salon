import { describe, expect, it } from "vitest";
import type { AvailabilityInput, DailyWindow } from "@barberbook/shared";
import {
  generateSlots,
  intersectWindows,
  subtractRanges,
} from "@barberbook/shared";

const TZ = "Asia/Colombo";
const DAY = "2026-02-09"; // Monday
const MONDAY = 1;

/** 2026-02-09 07:30 Asia/Colombo */
const NOW = new Date("2026-02-09T02:00:00.000Z");

const SHOP_WINDOWS: DailyWindow[] = [
  { weekday: MONDAY, startMinute: 540, endMinute: 780 }, // 09:00-13:00
  { weekday: MONDAY, startMinute: 840, endMinute: 1140 }, // 14:00-19:00
];

function baseInput(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    timeZone: TZ,
    date: DAY,
    now: NOW,
    settings: {
      slotIntervalMinutes: 60,
      minNoticeMinutes: 60,
      maxAdvanceDays: 30,
      bufferMinutes: 0,
    },
    durationMinutes: 60,
    shopWindows: SHOP_WINDOWS,
    barbers: [
      {
        id: "barber-a",
        sortOrder: 0,
        windows: SHOP_WINDOWS,
        hasOwnSchedule: false,
      },
    ],
    closures: [],
    timeBlocks: [],
    bookings: [],
    ...overrides,
  };
}

function times(slots: ReturnType<typeof generateSlots>): string[] {
  return slots.map((slot) =>
    new Date(slot.startMs).toLocaleTimeString("en-GB", {
      timeZone: TZ,
      hour: "2-digit",
      minute: "2-digit",
    }),
  );
}

describe("generateSlots", () => {
  it("splits the day around a lunch break", () => {
    const slots = generateSlots(baseInput());
    expect(times(slots)).toEqual([
      "09:00",
      "10:00",
      "11:00",
      "12:00",
      "14:00",
      "15:00",
      "16:00",
      "17:00",
      "18:00",
    ]);
  });

  it("steps 45-minute slots from an 08:00 opening", () => {
    const slots = generateSlots(
      baseInput({
        shopWindows: [{ weekday: MONDAY, startMinute: 480, endMinute: 780 }],
        durationMinutes: 45,
        settings: {
          slotIntervalMinutes: 45,
          minNoticeMinutes: 0,
          maxAdvanceDays: 30,
          bufferMinutes: 0,
        },
      }),
    );
    expect(times(slots)).toEqual([
      "08:00",
      "08:45",
      "09:30",
      "10:15",
      "11:00",
      "11:45",
    ]);
  });

  it("allows a service that ends exactly at closing time", () => {
    const slots = generateSlots(baseInput());
    expect(times(slots)).toContain("18:00");
  });

  it("rejects a service longer than any free gap", () => {
    const slots = generateSlots(
      baseInput({
        settings: {
          slotIntervalMinutes: 60,
          minNoticeMinutes: 0,
          maxAdvanceDays: 30,
          bufferMinutes: 0,
        },
        durationMinutes: 320,
      }),
    );
    // The longest free window is 300 minutes, so nothing fits.
    expect(slots).toHaveLength(0);
  });

  it("allows back-to-back bookings (half-open ranges)", () => {
    const nineAm = new Date("2026-02-09T03:30:00.000Z").getTime();
    const slots = generateSlots(
      baseInput({
        bookings: [
          {
            staffId: "barber-a",
            startMs: nineAm,
            endMs: nineAm + 60 * 60_000,
            occupiesUntilMs: nineAm + 60 * 60_000,
          },
        ],
      }),
    );
    expect(times(slots)[0]).toBe("10:00");
  });

  it("does not offer slots inside the minimum notice window", () => {
    const slots = generateSlots(
      baseInput({
        now: new Date("2026-02-09T04:00:00.000Z"), // 09:30 local
        settings: {
          slotIntervalMinutes: 30,
          minNoticeMinutes: 60,
          maxAdvanceDays: 30,
          bufferMinutes: 0,
        },
      }),
    );
    expect(times(slots)[0]).toBe("10:30");
  });

  it("includes the last day of the advance window and rejects the next", () => {
    const wednesday: DailyWindow[] = [
      { weekday: 3, startMinute: 540, endMinute: 1140 },
    ];
    const lastDay = generateSlots(
      baseInput({
        date: "2026-03-11", // 30 days after 2026-02-09
        shopWindows: wednesday,
      }),
    );
    expect(lastDay.length).toBeGreaterThan(0);
    const beyond = generateSlots(
      baseInput({ date: "2026-03-12", shopWindows: wednesday }),
    );
    expect(beyond).toEqual([]);
  });

  it("rejects past dates", () => {
    expect(generateSlots(baseInput({ date: "2026-02-08" }))).toEqual([]);
  });

  it("skips a barber who is on leave but keeps the other", () => {
    const slots = generateSlots(
      baseInput({
        barbers: [
          {
            id: "barber-a",
            sortOrder: 0,
            windows: [],
            hasOwnSchedule: false,
          },
          {
            id: "barber-b",
            sortOrder: 1,
            windows: [],
            hasOwnSchedule: false,
          },
        ],
        closures: [{ staffId: "barber-a" }],
      }),
    );
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((slot) => slot.staffIds.join() === "barber-b")).toBe(true);
  });

  it("closes everything when the shop is closed", () => {
    expect(generateSlots(baseInput({ closures: [{ staffId: null }] }))).toEqual(
      [],
    );
  });

  it("intersects a barber's own hours with shop hours", () => {
    const slots = generateSlots(
      baseInput({
        barbers: [
          {
            id: "barber-a",
            sortOrder: 0,
            hasOwnSchedule: true,
            windows: [{ weekday: MONDAY, startMinute: 600, endMinute: 960 }],
          },
        ],
      }),
    );
    expect(times(slots)).toEqual([
      "10:00",
      "11:00",
      "12:00",
      "14:00",
      "15:00",
    ]);
  });

  it("treats a barber with own hours and no row that day as off", () => {
    const slots = generateSlots(
      baseInput({
        barbers: [
          {
            id: "barber-a",
            sortOrder: 0,
            hasOwnSchedule: true,
            windows: [{ weekday: 2, startMinute: 540, endMinute: 1140 }],
          },
        ],
      }),
    );
    expect(slots).toEqual([]);
  });

  it("unions start times across barbers when Any is selected", () => {
    const slots = generateSlots(
      baseInput({
        barbers: [
          {
            id: "barber-a",
            sortOrder: 0,
            hasOwnSchedule: true,
            windows: [{ weekday: MONDAY, startMinute: 540, endMinute: 660 }],
          },
          {
            id: "barber-b",
            sortOrder: 1,
            hasOwnSchedule: true,
            windows: [{ weekday: MONDAY, startMinute: 600, endMinute: 720 }],
          },
        ],
      }),
    );
    expect(times(slots)).toEqual(["09:00", "10:00", "11:00"]);
    expect(slots.find((slot) => times([slot])[0] === "10:00")?.staffIds).toEqual([
      "barber-a",
      "barber-b",
    ]);
  });

  it("filters to the requested barber", () => {
    const slots = generateSlots(
      baseInput({
        barbers: [
          { id: "barber-a", sortOrder: 0, windows: [], hasOwnSchedule: false },
          { id: "barber-b", sortOrder: 1, windows: [], hasOwnSchedule: false },
        ],
        requestedStaffId: "barber-b",
      }),
    );
    expect(slots.every((slot) => slot.staffIds.join() === "barber-b")).toBe(true);
  });

  it("adds the buffer after the service", () => {
    const slots = generateSlots(
      baseInput({
        settings: {
          slotIntervalMinutes: 30,
          minNoticeMinutes: 0,
          maxAdvanceDays: 30,
          bufferMinutes: 15,
        },
        durationMinutes: 45,
      }),
    );
    // 12:00 would need 45+15=60 minutes before 13:00, which fits exactly.
    expect(times(slots)).toContain("12:00");
    // 12:30 would not.
    expect(times(slots)).not.toContain("12:30");
  });

  it("a cancelled booking frees the slot (it is simply not passed in)", () => {
    const nineAm = new Date("2026-02-09T03:30:00.000Z").getTime();
    const withActive = generateSlots(
      baseInput({
        bookings: [
          {
            staffId: "barber-a",
            startMs: nineAm,
            endMs: nineAm + 60 * 60_000,
            occupiesUntilMs: nineAm + 60 * 60_000,
          },
        ],
      }),
    );
    const withCancelled = generateSlots(baseInput({ bookings: [] }));
    expect(times(withActive)).not.toContain("09:00");
    expect(times(withCancelled)).toContain("09:00");
  });

  it("handles late-evening windows across the UTC date boundary", () => {
    const slots = generateSlots(
      baseInput({
        shopWindows: [{ weekday: MONDAY, startMinute: 1380, endMinute: 1440 }],
        durationMinutes: 30,
        settings: {
          slotIntervalMinutes: 30,
          minNoticeMinutes: 0,
          maxAdvanceDays: 30,
          bufferMinutes: 0,
        },
      }),
    );
    expect(times(slots)).toEqual(["23:00", "23:30"]);
    // 23:30 Colombo is 18:00 UTC on the same date.
    expect(new Date(slots[0]?.startMs ?? 0).toISOString()).toBe(
      "2026-02-09T17:30:00.000Z",
    );
  });
});

describe("range helpers", () => {
  it("subtracts overlapping busy ranges", () => {
    const free = subtractRanges(
      [{ startMs: 0, endMs: 100 }],
      [{ startMs: 20, endMs: 30 }],
    );
    expect(free).toEqual([
      { startMs: 0, endMs: 20 },
      { startMs: 30, endMs: 100 },
    ]);
  });

  it("intersects windows across weekdays", () => {
    const result = intersectWindows(
      [
        { weekday: 1, startMinute: 540, endMinute: 700 },
        { weekday: 2, startMinute: 540, endMinute: 700 },
      ],
      [{ weekday: 1, startMinute: 600, endMinute: 800 }],
    );
    expect(result).toEqual([{ weekday: 1, startMinute: 600, endMinute: 700 }]);
  });
});
