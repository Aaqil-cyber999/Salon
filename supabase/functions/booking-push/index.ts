/* ---------------------------------------------------------------------------
 * booking-push — Supabase Edge Function (Deno).
 *
 * Browser actions (called from the web app, no JWT):
 *   POST { action: "subscribe", bookingTokens: string[], subscription }
 *        -> verified with each booking's manage token, then stored.
 *   POST { action: "unsubscribe", bookingTokens: string[], endpoint }
 *        -> removes this device's subscription for those bookings.
 *
 * Cron drain (guarded by EMAIL_DISPATCH_SECRET):
 *   POST { drain: true }
 *        -> sends the day-before (~24 h) and hour-before (~1 h) reminders for
 *           pending/confirmed appointments, one row per subscription+kind.
 *
 * No manage token is stored: the client's token is hashed and matched against
 * bookings.manage_token_hash. VAPID keys live only in function secrets.
 * ------------------------------------------------------------------------- */

import webpush from "npm:web-push@3.6.7";
import {
  classifyReminder,
  reminderMessage,
  REMINDER_WINDOWS,
  type ReminderKind,
} from "../_shared/reminders.ts";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:hello@bookbarber.lk";
const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
const DISPATCH_SECRET = Deno.env.get("EMAIL_DISPATCH_SECRET") ?? "";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, apikey, x-dispatch-secret",
  "access-control-allow-methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

type Subscription = { endpoint: string; p256dh: string; auth: string };

function readSubscription(value: unknown): Subscription | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  const endpoint = typeof candidate.endpoint === "string" ? candidate.endpoint : "";
  const p256dh = typeof candidate.keys?.p256dh === "string" ? candidate.keys.p256dh : "";
  const auth = typeof candidate.keys?.auth === "string" ? candidate.keys.auth : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2048) return null;
  if (p256dh.length < 20 || p256dh.length > 200) return null;
  if (auth.length < 8 || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}

function readTokens(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (token): token is string =>
        typeof token === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(token),
    )
    .slice(0, 10);
}

type BookingRow = {
  id: string;
  starts_at: string;
  status: string;
  shop: { name?: string; timezone?: string } | null;
};

async function bookingByToken(
  token: string,
  fields: string,
): Promise<BookingRow | null> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/bookings?manage_token_hash=eq.${await sha256Hex(token)}&select=${fields}`,
    { headers: restHeaders() },
  );
  if (!response.ok) {
    console.error("booking lookup failed", response.status);
    return null;
  }
  const rows = (await response.json()) as BookingRow[];
  return rows[0] ?? null;
}

async function subscribe(body: Record<string, unknown>): Promise<Response> {
  const subscription = readSubscription(body.subscription);
  const tokens = readTokens(body.bookingTokens);
  if (!subscription) {
    return json(
      { error: { code: "validation_error", message: "Invalid push subscription." } },
      400,
    );
  }
  if (tokens.length === 0) {
    return json({ ok: true, enabled: 0, skipped: 0 });
  }

  let enabled = 0;
  let skipped = 0;
  for (const token of tokens) {
    const booking = await bookingByToken(token, "id,starts_at,status");
    if (
      !booking ||
      !["pending", "confirmed"].includes(booking.status) ||
      Date.parse(booking.starts_at) <= Date.now()
    ) {
      skipped += 1;
      continue;
    }
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?on_conflict=booking_id,endpoint`,
      {
        method: "POST",
        headers: restHeaders({
          Prefer: "resolution=merge-duplicates,return=minimal",
        }),
        body: JSON.stringify({
          booking_id: booking.id,
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        }),
      },
    );
    if (response.ok) enabled += 1;
    else {
      skipped += 1;
      console.error("subscription store failed", response.status);
    }
  }
  return json({ ok: true, enabled, skipped });
}

async function unsubscribe(body: Record<string, unknown>): Promise<Response> {
  const subscription = readSubscription(body.subscription);
  const tokens = readTokens(body.bookingTokens);
  if (!subscription || tokens.length === 0) {
    return json({ ok: true, removed: 0 });
  }

  let removed = 0;
  for (const token of tokens) {
    const booking = await bookingByToken(token, "id");
    if (!booking) continue;
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?booking_id=eq.${booking.id}&endpoint=eq.${encodeURIComponent(subscription.endpoint)}`,
      { method: "DELETE", headers: restHeaders() },
    );
    if (response.ok) removed += 1;
  }
  return json({ ok: true, removed });
}

async function fetchDueBookings(
  kind: ReminderKind,
  now: number,
): Promise<BookingRow[]> {
  const window = REMINDER_WINDOWS[kind];
  const from = new Date(now + window.fromMinutes * 60_000).toISOString();
  const to = new Date(now + window.toMinutes * 60_000).toISOString();
  const url = new URL(`${SUPABASE_URL}/rest/v1/bookings`);
  url.searchParams.set("select", "id,starts_at,status,shop:shops(name,timezone)");
  url.searchParams.set("status", "in.(pending,confirmed)");
  url.searchParams.set("and", `(starts_at.gte.${from},starts_at.lte.${to})`);
  const response = await fetch(url, { headers: restHeaders() });
  if (!response.ok) {
    console.error("due bookings query failed", response.status, kind);
    return [];
  }
  return (await response.json()) as BookingRow[];
}

type StoredSubscription = Subscription & { id: string };

async function subscriptionsFor(bookingId: string): Promise<StoredSubscription[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?booking_id=eq.${bookingId}&select=id,endpoint,p256dh,auth`,
    { headers: restHeaders() },
  );
  if (!response.ok) return [];
  return (await response.json()) as StoredSubscription[];
}

async function deliveredSubscriptionIds(
  kind: ReminderKind,
  ids: string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/push_deliveries?select=subscription_id&kind=eq.${kind}&subscription_id=in.(${ids.join(",")})`,
    { headers: restHeaders() },
  );
  if (!response.ok) return new Set();
  const rows = (await response.json()) as { subscription_id: string }[];
  return new Set(rows.map((row) => row.subscription_id));
}

async function markDelivered(subscriptionId: string, kind: ReminderKind) {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/push_deliveries?on_conflict=subscription_id,kind`,
    {
      method: "POST",
      headers: restHeaders({
        Prefer: "resolution=ignore-duplicates,return=minimal",
      }),
      body: JSON.stringify({ subscription_id: subscriptionId, kind }),
    },
  );
  if (!response.ok) {
    console.error("delivery record failed", response.status);
  }
}

async function removeSubscription(id: string) {
  await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.${id}`, {
    method: "DELETE",
    headers: restHeaders(),
  });
}

async function drain(): Promise<Response> {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return json(
      { error: { code: "not_configured", message: "VAPID keys are missing." } },
      500,
    );
  }
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  const now = Date.now();
  const summary = { sent: 0, failed: 0, removed: 0, bookings: 0 };

  for (const kind of ["day_before", "hour_before"] as ReminderKind[]) {
    const bookings = await fetchDueBookings(kind, now);
    for (const booking of bookings) {
      if (classifyReminder(booking.starts_at, now) !== kind) continue;
      const subscriptions = await subscriptionsFor(booking.id);
      if (subscriptions.length === 0) continue;
      summary.bookings += 1;
      const delivered = await deliveredSubscriptionIds(
        kind,
        subscriptions.map((subscription) => subscription.id),
      );

      const message = reminderMessage(
        kind,
        booking.starts_at,
        booking.shop?.timezone || "Asia/Colombo",
        booking.shop?.name || "your barbershop",
      );
      const payload = JSON.stringify({
        ...message,
        tag: `${kind}-${booking.id}`,
        url: APP_URL ? `${APP_URL}/find-booking` : "/find-booking",
      });

      for (const subscription of subscriptions) {
        if (delivered.has(subscription.id)) continue;
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            payload,
            { TTL: 15 * 60 },
          );
          await markDelivered(subscription.id, kind);
          summary.sent += 1;
        } catch (error) {
          summary.failed += 1;
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await removeSubscription(subscription.id);
            summary.removed += 1;
          } else {
            console.error("push send failed", status ?? error);
          }
        }
      }
    }
  }

  return json({ ok: true, ...summary });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (request.method !== "POST") {
    return json({ error: { code: "method_not_allowed" } }, 405);
  }
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return json(
      { error: { code: "not_configured", message: "Supabase env is missing." } },
      500,
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: { code: "validation_error", message: "Invalid JSON." } }, 400);
  }

  if (body.drain === true) {
    if (!DISPATCH_SECRET || request.headers.get("x-dispatch-secret") !== DISPATCH_SECRET) {
      return json({ error: { code: "unauthorized" } }, 401);
    }
    return drain();
  }

  if (body.action === "subscribe") return subscribe(body);
  if (body.action === "unsubscribe") return unsubscribe(body);

  return json(
    { error: { code: "validation_error", message: "Unknown action." } },
    400,
  );
});
