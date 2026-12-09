import { beforeEach, describe, expect, it } from "vitest";
import { consumeRateLimit, resetRateLimits } from "./lib/rate-limit";

describe("consumeRateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows requests up to the limit and blocks the next one", () => {
    const start = 1_000_000;
    for (let i = 0; i < 3; i += 1) {
      expect(consumeRateLimit("ip:test", 3, 60_000, start + i).ok).toBe(true);
    }
    const blocked = consumeRateLimit("ip:test", 3, 60_000, start + 3);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("keeps separate buckets per key", () => {
    const start = 1_000_000;
    expect(consumeRateLimit("a", 1, 60_000, start).ok).toBe(true);
    expect(consumeRateLimit("a", 1, 60_000, start + 1).ok).toBe(false);
    expect(consumeRateLimit("b", 1, 60_000, start + 1).ok).toBe(true);
  });

  it("resets once the window has passed", () => {
    const start = 1_000_000;
    expect(consumeRateLimit("ip:test", 1, 60_000, start).ok).toBe(true);
    expect(consumeRateLimit("ip:test", 1, 60_000, start + 59_000).ok).toBe(
      false,
    );
    expect(consumeRateLimit("ip:test", 1, 60_000, start + 60_000).ok).toBe(
      true,
    );
  });
});
