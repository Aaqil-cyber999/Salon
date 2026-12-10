/* ---------------------------------------------------------------------------
 * send-email — Supabase Edge Function (Deno).
 *
 * Two entry shapes, both guarded by EMAIL_DISPATCH_SECRET:
 *   POST { type: "INSERT", table: "email_outbox", record: { id } }
 *        -> Database Webhook: deliver that one row.
 *   POST { drain: true }
 *        -> pg_cron fallback: deliver every pending row that is due.
 *
 * The outbox is the source of truth. The function only claims rows that are
 * still pending, so duplicate webhook deliveries cannot send twice. Resend's
 * Idempotency-Key (row id) covers retries after a mid-flight crash.
 * ------------------------------------------------------------------------- */

import {
  dispatchRow,
  isRetryableStatus,
  type RowPatch,
  type SendResult,
} from "../_shared/dispatch.ts";
import { renderEmail, type EmailMessage, type OutboxRow } from "../_shared/emails.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") ?? "";
const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
const DISPATCH_SECRET = Deno.env.get("EMAIL_DISPATCH_SECRET") ?? "";

const STALE_SENDING_MS = 15 * 60_000;
const BATCH_LIMIT = 25;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function restHeaders(): Record<string, string> {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
  };
}

async function restFailure(context: string, response: Response): Promise<void> {
  let detail = "";
  try {
    detail = (await response.text()).slice(0, 300);
  } catch {
    /* body already consumed or empty */
  }
  console.error(`outbox ${context} failed`, response.status, detail);
}

async function fetchRow(id: string): Promise<OutboxRow | null> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/email_outbox?id=eq.${encodeURIComponent(id)}&select=*`,
    { headers: restHeaders() },
  );
  if (!response.ok) {
    await restFailure("fetch", response);
    return null;
  }
  const rows = (await response.json()) as OutboxRow[];
  return rows[0] ?? null;
}

/** Atomically move pending -> sending; returns the claimed row or null. */
async function claimRow(id: string): Promise<OutboxRow | null> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/email_outbox?id=eq.${encodeURIComponent(id)}&status=eq.pending`,
    {
      method: "PATCH",
      headers: { ...restHeaders(), Prefer: "return=representation" },
      body: JSON.stringify({
        status: "sending",
        scheduled_at: new Date().toISOString(),
      }),
    },
  );
  if (!response.ok) {
    await restFailure("claim", response);
    return null;
  }
  const rows = (await response.json()) as OutboxRow[];
  return rows[0] ?? null;
}

async function updateRow(id: string, patch: RowPatch): Promise<void> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/email_outbox?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: restHeaders(),
      body: JSON.stringify(patch),
    },
  );
  if (!response.ok) {
    await restFailure("update", response);
  }
}

/** Rows stuck in "sending" after a crash are returned to the queue. */
async function reclaimStale(): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_SENDING_MS).toISOString();
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/email_outbox?status=eq.sending&scheduled_at=lt.${cutoff}`,
    {
      method: "PATCH",
      headers: restHeaders(),
      body: JSON.stringify({
        status: "pending",
        last_error: "reclaimed_stale_sending",
      }),
    },
  );
  if (!response.ok) await restFailure("reclaim", response);
}

async function dueRows(): Promise<OutboxRow[]> {
  const now = new Date().toISOString();
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/email_outbox?status=eq.pending&scheduled_at=lte.${now}&order=scheduled_at.asc&limit=${BATCH_LIMIT}&select=*`,
    { headers: restHeaders() },
  );
  if (!response.ok) {
    await restFailure("due", response);
    return [];
  }
  return (await response.json()) as OutboxRow[];
}

async function sendWithResend(
  row: OutboxRow,
  message: EmailMessage,
): Promise<SendResult> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": row.id,
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [row.recipient_email],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });

  if (response.ok) return { ok: true };

  let detail = `resend_${response.status}`;
  try {
    const body = (await response.json()) as { message?: string; name?: string };
    detail = body.message || body.name || detail;
  } catch {
    /* Non-JSON error body; keep the status. */
  }
  return {
    ok: false,
    retryable: isRetryableStatus(response.status),
    message: detail,
  };
}

function deliver(row: OutboxRow) {
  return dispatchRow(row, {
    render: (entry) => renderEmail(entry, APP_URL),
    send: sendWithResend,
    update: updateRow,
    now: () => new Date(),
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  if (!DISPATCH_SECRET || req.headers.get("x-dispatch-secret") !== DISPATCH_SECRET) {
    return json({ error: "unauthorized" }, 401);
  }

  /* No domain yet: keep rows queued instead of failing them. */
  if (!SUPABASE_URL || !SERVICE_KEY || !RESEND_API_KEY || !EMAIL_FROM || !APP_URL) {
    return json({ error: "not_configured" }, 503);
  }

  let body: { drain?: boolean; record?: { id?: string } } = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (body.drain) {
    await reclaimStale();
    const rows = await dueRows();
    const results: Record<string, string> = {};
    for (const due of rows) {
      const claimed = await claimRow(due.id);
      if (!claimed) {
        results[due.id] = "skipped_claimed";
        continue;
      }
      results[due.id] = await deliver(claimed);
    }
    return json({ processed: rows.length, results });
  }

  const id = body.record?.id;
  if (!id) return json({ error: "missing_record_id" }, 400);

  const claimed = await claimRow(id);
  if (!claimed) return json({ skipped: true });

  const outcome = await deliver(claimed);
  return json({ outcome });
});
