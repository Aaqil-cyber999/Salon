import { describe, expect, it } from "vitest";
import {
  cancelBookingSchema,
  createBookingSchema,
  lookupBookingSchema,
  lookupBookingByPhoneSchema,
  lookupBookingsByPhoneSchema,
  rescheduleBookingSchema,
  shopSlugParamSchema,
  tokenParamSchema,
} from "@barberbook/shared/schemas";
import { normalizeSriLankanPhone } from "@barberbook/shared";

const SERVICE_ID = "0b8a2a1e-6c1d-4f1e-9a8f-2d3c4b5a6e7f";
const STAFF_ID = "9d7c6b5a-4e3f-2a1b-8c9d-0e1f2a3b4c5d";

const validBooking = {
  serviceId: SERVICE_ID,
  staffId: STAFF_ID,
  startsAt: "2026-12-10T10:30:00+05:30",
  customerName: "Nimal Perera",
  customerPhone: "077 123 4567",
};

describe("normalizeSriLankanPhone", () => {
  it("accepts local, national and international formats", () => {
    expect(normalizeSriLankanPhone("0771234567")).toBe("+94771234567");
    expect(normalizeSriLankanPhone("94771234567")).toBe("+94771234567");
    expect(normalizeSriLankanPhone("+94771234567")).toBe("+94771234567");
  });

  it("ignores spaces, dashes, dots and parentheses", () => {
    expect(normalizeSriLankanPhone("(077) 123-4567")).toBe("+94771234567");
    expect(normalizeSriLankanPhone("+94 77.123.4567")).toBe("+94771234567");
  });

  it("rejects non-mobile and malformed numbers", () => {
    expect(normalizeSriLankanPhone("0112345678")).toBeNull();
    expect(normalizeSriLankanPhone("077123456")).toBeNull();
    expect(normalizeSriLankanPhone("07712345678")).toBeNull();
    expect(normalizeSriLankanPhone("07712345ab")).toBeNull();
    expect(normalizeSriLankanPhone("+9477123456789")).toBeNull();
    expect(normalizeSriLankanPhone("")).toBeNull();
  });
});

describe("createBookingSchema", () => {
  it("accepts a valid online booking payload", () => {
    const parsed = createBookingSchema.safeParse(validBooking);
    expect(parsed.success).toBe(true);
  });

  it("rejects an invalid phone number", () => {
    const parsed = createBookingSchema.safeParse({
      ...validBooking,
      customerPhone: "12345",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects malformed ISO instants", () => {
    for (const startsAt of [
      "2026-12-10",
      "2026-12-10T10:30:00",
      "not-a-date",
    ]) {
      expect(
        createBookingSchema.safeParse({ ...validBooking, startsAt }).success,
      ).toBe(false);
    }
  });

  it("rejects short names and over-long notes", () => {
    expect(
      createBookingSchema.safeParse({ ...validBooking, customerName: "A" })
        .success,
    ).toBe(false);
    expect(
      createBookingSchema.safeParse({
        ...validBooking,
        customerNote: "x".repeat(201),
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields instead of silently ignoring them", () => {
    const parsed = createBookingSchema.safeParse({
      ...validBooking,
      totalCents: 0,
      status: "confirmed",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a service id that is not a UUID", () => {
    expect(
      createBookingSchema.safeParse({ ...validBooking, serviceId: "1" })
        .success,
    ).toBe(false);
  });
});

describe("manage-link schemas", () => {
  it("requires a reasonably long manage token", () => {
    expect(tokenParamSchema.safeParse({ token: "short" }).success).toBe(false);
    expect(
      tokenParamSchema.safeParse({ token: "a".repeat(43) }).success,
    ).toBe(true);
  });

  it("reschedule expects an ISO instant and allows staff changes", () => {
    expect(
      rescheduleBookingSchema.safeParse({
        startsAt: "2026-12-10T10:30:00+05:30",
        staffId: null,
      }).success,
    ).toBe(true);
    expect(
      rescheduleBookingSchema.safeParse({ startsAt: "tomorrow" }).success,
    ).toBe(false);
  });

  it("cancel caps the reason length", () => {
    expect(cancelBookingSchema.safeParse({ reason: "x".repeat(200) }).success).toBe(
      true,
    );
    expect(cancelBookingSchema.safeParse({ reason: "x".repeat(201) }).success).toBe(
      false,
    );
    expect(cancelBookingSchema.safeParse({}).success).toBe(true);
  });

  it("lookup requires a shop slug and rejects reserved slugs", () => {
    expect(
      lookupBookingSchema.safeParse({
        slug: "ceylon-fade",
        reference: "bk-abc123",
        phone: "0771234567",
      }).success,
    ).toBe(true);
    expect(
      shopSlugParamSchema.safeParse({ slug: "admin" }).success,
    ).toBe(false);
    expect(
      lookupBookingSchema.safeParse({
        slug: "ceylon-fade",
        reference: "",
        phone: "0771234567",
      }).success,
    ).toBe(false);
  });

  it("phone-only lookup accepts a valid number and nothing else", () => {
    expect(
      lookupBookingsByPhoneSchema.safeParse({ phone: "0771234567" }).success,
    ).toBe(true);
    expect(
      lookupBookingsByPhoneSchema.safeParse({
        phone: "0771234567",
        turnstileToken: "token",
      }).success,
    ).toBe(true);
    expect(
      lookupBookingsByPhoneSchema.safeParse({ phone: "12345" }).success,
    ).toBe(false);
    expect(
      lookupBookingsByPhoneSchema.safeParse({
        phone: "0771234567",
        slug: "ceylon-fade",
      }).success,
    ).toBe(false);
  });

  it("phone + reference claim needs both fields", () => {
    expect(
      lookupBookingByPhoneSchema.safeParse({
        phone: "0771234567",
        reference: "BK-7F3K9Q",
      }).success,
    ).toBe(true);
    expect(
      lookupBookingByPhoneSchema.safeParse({ phone: "0771234567" }).success,
    ).toBe(false);
    expect(
      lookupBookingByPhoneSchema.safeParse({
        phone: "0771234567",
        reference: "   ",
      }).success,
    ).toBe(false);
  });
});
