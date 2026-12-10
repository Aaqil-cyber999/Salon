/* ---------------------------------------------------------------------------
 * Outbox dispatch core. Pure module: no Deno, no network. The Edge Function
 * injects `send` (Resend REST) and `update` (PostgREST), which keeps the
 * retry/idempotency rules unit-testable in Node.
 * ------------------------------------------------------------------------- */

import type { EmailMessage, OutboxRow } from "./emails.ts";

export const MAX_ATTEMPTS = 5;

/** 1 min, 5 min, 15 min, 60 min, then failed. */
export function backoffMs(attempts: number): number {
  const minutes = [1, 5, 15, 60][Math.min(Math.max(attempts, 1), 4) - 1] ?? 60;
  return minutes * 60_000;
}

export type SendResult =
  | { ok: true }
  | { ok: false; retryable: boolean; message: string };

export type RowPatch = {
  status: "pending" | "sending" | "sent" | "failed";
  attempts?: number;
  last_error?: string | null;
  scheduled_at?: string;
  sent_at?: string | null;
};

export type DispatchDeps = {
  render: (row: OutboxRow) => EmailMessage;
  send: (row: OutboxRow, message: EmailMessage) => Promise<SendResult>;
  update: (id: string, patch: RowPatch) => Promise<void>;
  now: () => Date;
};

export type DispatchOutcome = "sent" | "retry" | "failed";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 500);
  return String(error).slice(0, 500);
}

function retryOrFail(
  row: OutboxRow,
  message: string,
  retryable: boolean,
  deps: DispatchDeps,
): Promise<DispatchOutcome> {
  const attempts = row.attempts + 1;
  if (retryable && attempts < MAX_ATTEMPTS) {
    const next = new Date(deps.now().getTime() + backoffMs(attempts));
    return deps
      .update(row.id, {
        status: "pending",
        attempts,
        last_error: message,
        scheduled_at: next.toISOString(),
      })
      .then(() => "retry" as const);
  }
  return deps
    .update(row.id, { status: "failed", attempts, last_error: message })
    .then(() => "failed" as const);
}

export async function dispatchRow(
  row: OutboxRow,
  deps: DispatchDeps,
): Promise<DispatchOutcome> {
  let message: EmailMessage;
  try {
    message = deps.render(row);
  } catch (error) {
    await deps.update(row.id, {
      status: "failed",
      attempts: row.attempts + 1,
      last_error: `render_failed: ${errorMessage(error)}`,
    });
    return "failed";
  }

  try {
    const result = await deps.send(row, message);
    if (result.ok) {
      await deps.update(row.id, {
        status: "sent",
        attempts: row.attempts + 1,
        last_error: null,
        sent_at: deps.now().toISOString(),
      });
      return "sent";
    }
    return retryOrFail(row, result.message, result.retryable, deps);
  } catch (error) {
    /* Network failure throws instead of returning a HTTP status. */
    return retryOrFail(row, errorMessage(error), true, deps);
  }
}

/** HTTP status from Resend: only 429 and 5xx are worth retrying. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}
