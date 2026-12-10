import { describe, expect, it, vi } from "vitest";
import type { OutboxRow } from "./emails.ts";
import {
  MAX_ATTEMPTS,
  backoffMs,
  dispatchRow,
  isRetryableStatus,
  type DispatchDeps,
  type RowPatch,
  type SendResult,
} from "./dispatch.ts";

const NOW = new Date("2026-12-10T09:00:00.000Z");

function makeRow(attempts = 0): OutboxRow {
  return {
    id: "row-1",
    kind: "booking_created",
    recipient_kind: "customer",
    recipient_email: "someone@example.com",
    payload: {},
    attempts,
  };
}

function makeDeps(send: SendResult | Error): {
  deps: DispatchDeps;
  updates: Array<{ id: string; patch: RowPatch }>;
} {
  const updates: Array<{ id: string; patch: RowPatch }> = [];
  const deps: DispatchDeps = {
    render: () => ({ subject: "s", html: "<p>h</p>", text: "t" }),
    send: vi.fn(async () => {
      if (send instanceof Error) throw send;
      return send;
    }),
    update: async (id, patch) => {
      updates.push({ id, patch });
    },
    now: () => NOW,
  };
  return { deps, updates };
}

describe("backoffMs", () => {
  it("escalates 1 → 5 → 15 → 60 minutes", () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(2)).toBe(300_000);
    expect(backoffMs(3)).toBe(900_000);
    expect(backoffMs(4)).toBe(3_600_000);
  });

  it("clamps out-of-range attempt counts", () => {
    expect(backoffMs(0)).toBe(60_000);
    expect(backoffMs(9)).toBe(3_600_000);
  });
});

describe("isRetryableStatus", () => {
  it("retries 429 and server errors only", () => {
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(503)).toBe(true);
    expect(isRetryableStatus(400)).toBe(false);
    expect(isRetryableStatus(401)).toBe(false);
    expect(isRetryableStatus(422)).toBe(false);
  });
});

describe("dispatchRow", () => {
  it("marks the row sent on success", async () => {
    const { deps, updates } = makeDeps({ ok: true });
    const outcome = await dispatchRow(makeRow(), deps);
    expect(outcome).toBe("sent");
    expect(updates).toEqual([
      {
        id: "row-1",
        patch: {
          status: "sent",
          attempts: 1,
          last_error: null,
          sent_at: NOW.toISOString(),
        },
      },
    ]);
  });

  it("requeues a 429 with one-minute backoff", async () => {
    const { deps, updates } = makeDeps({
      ok: false,
      retryable: true,
      message: "rate_limited (429)",
    });
    const outcome = await dispatchRow(makeRow(0), deps);
    expect(outcome).toBe("retry");
    expect(updates[0].patch).toMatchObject({ status: "pending", attempts: 1 });
    expect(updates[0].patch.scheduled_at).toBe(
      new Date(NOW.getTime() + 60_000).toISOString(),
    );
  });

  it("uses a longer backoff when the row already failed before", async () => {
    const { deps, updates } = makeDeps({
      ok: false,
      retryable: true,
      message: "server_error (500)",
    });
    await dispatchRow(makeRow(2), deps);
    expect(updates[0].patch).toMatchObject({ status: "pending", attempts: 3 });
    expect(updates[0].patch.scheduled_at).toBe(
      new Date(NOW.getTime() + 900_000).toISOString(),
    );
  });

  it("gives up once MAX_ATTEMPTS retries are used up", async () => {
    const { deps, updates } = makeDeps({
      ok: false,
      retryable: true,
      message: "server_error (500)",
    });
    const outcome = await dispatchRow(makeRow(MAX_ATTEMPTS - 1), deps);
    expect(outcome).toBe("failed");
    expect(updates[0].patch.status).toBe("failed");
    expect(updates[0].patch.scheduled_at).toBeUndefined();
  });

  it("fails terminally on a non-retryable 4xx", async () => {
    const { deps, updates } = makeDeps({
      ok: false,
      retryable: false,
      message: "validation_error (422)",
    });
    const outcome = await dispatchRow(makeRow(0), deps);
    expect(outcome).toBe("failed");
    expect(updates[0].patch).toMatchObject({
      status: "failed",
      attempts: 1,
      last_error: "validation_error (422)",
    });
  });

  it("treats a thrown network error as retryable", async () => {
    const { deps, updates } = makeDeps(new Error("ECONNRESET"));
    const outcome = await dispatchRow(makeRow(0), deps);
    expect(outcome).toBe("retry");
    expect(updates[0].patch).toMatchObject({
      status: "pending",
      attempts: 1,
      last_error: "ECONNRESET",
    });
  });

  it("fails the row when rendering throws", async () => {
    const { deps, updates } = makeDeps({ ok: true });
    deps.render = vi.fn(() => {
      throw new Error("bad payload");
    });
    const outcome = await dispatchRow(makeRow(1), deps);
    expect(outcome).toBe("failed");
    expect(updates[0].patch).toMatchObject({
      status: "failed",
      attempts: 2,
    });
    expect(updates[0].patch.last_error).toContain("render_failed: bad payload");
    expect(deps.send).not.toHaveBeenCalled();
  });
});
