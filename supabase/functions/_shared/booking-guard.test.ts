import { describe, expect, it } from "vitest";
import { parseBookingGuardBody, statusForRpcCode } from "./booking-guard";

const HASH = "a".repeat(64);

function valid(overrides: Record<string, unknown> = {}) {
  return {
    slug: "ceylon-fade",
    serviceId: "11111111-1111-4111-8111-111111111111",
    staffId: null,
    startsAt: "2026-12-15T10:00:00.000Z",
    customerName: "Nimal Perera",
    customerPhone: "+94771234567",
    customerEmail: "nimal@example.com",
    customerNote: "Near the front",
    idempotencyKey: "idem-1",
    tokenHash: HASH,
    turnstileToken: "token",
    ...overrides,
  };
}

describe("parseBookingGuardBody", () => {
  it("accepts a complete booking body", () => {
    const parsed = parseBookingGuardBody(valid());
    expect(parsed).not.toBeNull();
    expect(parsed?.staffId).toBeNull();
    expect(parsed?.customerEmail).toBe("nimal@example.com");
  });

  it("accepts an optional staff id", () => {
    const parsed = parseBookingGuardBody(
      valid({ staffId: "22222222-2222-4222-8222-222222222222" }),
    );
    expect(parsed?.staffId).toBe("22222222-2222-4222-8222-222222222222");
  });

  it("treats empty optional text as absent", () => {
    const parsed = parseBookingGuardBody(
      valid({ customerEmail: "", customerNote: "", idempotencyKey: "" }),
    );
    expect(parsed?.customerEmail).toBeNull();
    expect(parsed?.customerNote).toBeNull();
    expect(parsed?.idempotencyKey).toBeNull();
  });

  it("rejects a malformed token hash", () => {
    expect(parseBookingGuardBody(valid({ tokenHash: "short" }))).toBeNull();
  });

  it("rejects a malformed service id", () => {
    expect(parseBookingGuardBody(valid({ serviceId: "service-1" }))).toBeNull();
  });

  it("rejects an unparseable start time", () => {
    expect(parseBookingGuardBody(valid({ startsAt: "next tuesday" }))).toBeNull();
  });

  it("rejects a missing customer name or phone", () => {
    expect(parseBookingGuardBody(valid({ customerName: " " }))).toBeNull();
    expect(parseBookingGuardBody(valid({ customerPhone: "" }))).toBeNull();
  });

  it("rejects non-object input", () => {
    expect(parseBookingGuardBody(null)).toBeNull();
    expect(parseBookingGuardBody("nope")).toBeNull();
  });
});

describe("statusForRpcCode", () => {
  it("maps known error codes", () => {
    expect(statusForRpcCode("not_found")).toBe(404);
    expect(statusForRpcCode("slot_unavailable")).toBe(409);
    expect(statusForRpcCode("booking_limit_reached")).toBe(409);
    expect(statusForRpcCode("validation_error")).toBe(400);
    expect(statusForRpcCode(undefined)).toBe(400);
  });
});
