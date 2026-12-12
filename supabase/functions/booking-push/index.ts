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
 *           Also flushes admin broadcast notifications that were not sent yet.
 *
 * Platform admin (requires the admin's Supabase access token):
 *   POST { action: "broadcast", title, body, url }
 *        -> stores an inbox notification and pushes it to every subscribed
 *           device immediately. Only platform_admins may call it.
 *
 * No manage token is stored: the client's token is hashed and matched against
 * bookings.manage_token_hash. VAPID keys live only in function secrets.
 * ------------------------------------------------------------------------- */

import webpush from "npm:web-push@3.6.7";
import {
  classifyReminder,
  isCustomReminderDue,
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
  "access-control-allow-headers": "content-type, apikey, authorization, x-dispatch-secret",
  "access-control-allow-methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS },
  });
}

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SERVICE_KEY,
    "Content-Type": "application/json",
    ...extra,
  };
  /* Legacy service_role keys are JWTs and need the bearer header. New
   * sb_secret_… keys grant service_role through apikey alone; sending them as
   * a bearer token makes PostgREST reject the request. */
  if (SERVICE_KEY.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${SERVICE_KEY}`;
  }
  return headers;
}

/** Runs a PostgREST request as the signed-in user (used for admin RPCs). */
function userHeaders(userToken: string): Record<string, string> {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${userToken}`,
    "Content-Type": "application/json",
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

  const reminderMinutes = typeof body.reminderMinutes === "number"
    ? Math.max(5, Math.min(180, Math.round(body.reminderMinutes)))
    : 60;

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
          reminder_minutes: reminderMinutes,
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

async function updateReminder(body: Record<string, unknown>): Promise<Response> {
  const tokens = readTokens(body.bookingTokens);
  const reminderMinutes = typeof body.reminderMinutes === "number"
    ? Math.max(5, Math.min(180, Math.round(body.reminderMinutes)))
    : 60;
  if (tokens.length === 0) {
    return json({ ok: true, updated: 0 });
  }

  let updated = 0;
  for (const token of tokens) {
    const booking = await bookingByToken(token, "id");
    if (!booking) continue;
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/push_subscriptions?booking_id=eq.${booking.id}`,
      {
        method: "PATCH",
        headers: restHeaders({ Prefer: "return=minimal" }),
        body: JSON.stringify({ reminder_minutes: reminderMinutes }),
      },
    );
    if (response.ok) updated += 1;
  }
  return json({ ok: true, updated });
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

/** Fetches bookings within the widest custom reminder window (up to 3 hours). */
async function fetchCustomDueBookings(now: number): Promise<BookingRow[]> {
  const from = new Date(now).toISOString();
  const to = new Date(now + 190 * 60_000).toISOString();
  const url = new URL(`${SUPABASE_URL}/rest/v1/bookings`);
  url.searchParams.set("select", "id,starts_at,status,shop:shops(name,timezone)");
  url.searchParams.set("status", "in.(pending,confirmed)");
  url.searchParams.set("and", `(starts_at.gte.${from},starts_at.lte.${to})`);
  const response = await fetch(url, { headers: restHeaders() });
  if (!response.ok) {
    console.error("custom due bookings query failed", response.status);
    return [];
  }
  return (await response.json()) as BookingRow[];
}

type StoredSubscription = Subscription & { id: string; reminder_minutes: number };

async function subscriptionsFor(bookingId: string): Promise<StoredSubscription[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?booking_id=eq.${bookingId}&select=id,endpoint,p256dh,auth,reminder_minutes`,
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

/* ------------------------------------------------------------------------- */
/* Admin broadcast notifications                                             */
/* ------------------------------------------------------------------------- */

type BroadcastNotification = {
  id: string;
  title: string;
  body: string;
  url: string;
};

type BroadcastSummary = {
  sent: number;
  failed: number;
  removed: number;
  devices: number;
};

function configureWebPush(): boolean {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  return true;
}

function bearerToken(
  request: Request,
  body: Record<string, unknown>,
): string {
  const header = request.headers.get("authorization") ?? "";
  if (/^bearer\s+/i.test(header)) return header.replace(/^bearer\s+/i, "").trim();
  return typeof body.accessToken === "string" ? body.accessToken.trim() : "";
}

/**
 * Inserts the notice through the database RPC. The function runs as the caller,
 * so `admin_create_notification` enforces platform-admin membership with the
 * same rule as RLS — no service-role trust required.
 */
async function createNotificationAsAdmin(
  userToken: string,
  notification: { title: string; body: string; url: string },
): Promise<{ id: string } | Response> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/rpc/admin_create_notification`,
    {
      method: "POST",
      headers: userHeaders(userToken),
      body: JSON.stringify({
        p_title: notification.title,
        p_body: notification.body,
        p_url: notification.url,
      }),
    },
  );
  const payload = (await response.json().catch(() => null)) as unknown;

  if (response.status === 401 || response.status === 403) {
    return json(
      {
        error: {
          code: "forbidden",
          message: "Only platform admins can send notifications.",
        },
      },
      403,
    );
  }
  if (!response.ok || typeof payload !== "string") {
    console.error("notification insert failed", response.status);
    return json(
      {
        error: { code: "store_failed", message: "Could not save the notification." },
      },
      500,
    );
  }
  return { id: payload };
}

function readBroadcast(
  body: Record<string, unknown>,
): { title: string; body: string; url: string } | Response {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message = typeof body.body === "string" ? body.body.trim() : "";
  let url = typeof body.url === "string" ? body.url.trim() : "/";
  if (!url) url = "/";

  if (title.length < 1 || title.length > 120) {
    return json(
      {
        error: {
          code: "validation_error",
          message: "Notification title must be 1-120 characters.",
        },
      },
      400,
    );
  }
  if (message.length < 1 || message.length > 500) {
    return json(
      {
        error: {
          code: "validation_error",
          message: "Notification message must be 1-500 characters.",
        },
      },
      400,
    );
  }
  if (url.length > 300 || !/^(\/|https:\/\/)/.test(url)) {
    return json(
      {
        error: {
          code: "validation_error",
          message: "Notification link must start with / or https://.",
        },
      },
      400,
    );
  }

  return { title, body: message, url };
}

/** Newest subscription row per endpoint; the same device may hold several bookings. */
async function allEndpoints(): Promise<Subscription[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?select=endpoint,p256dh,auth,created_at&order=created_at.desc`,
    { headers: restHeaders() },
  );
  if (!response.ok) {
    console.error("subscription list failed", response.status);
    return [];
  }
  const rows = (await response.json()) as (Subscription & { created_at: string })[];
  const seen = new Set<string>();
  const endpoints: Subscription[] = [];
  for (const row of rows) {
    if (seen.has(row.endpoint)) continue;
    seen.add(row.endpoint);
    endpoints.push({
      endpoint: row.endpoint,
      p256dh: row.p256dh,
      auth: row.auth,
    });
  }
  return endpoints;
}

async function deliveredEndpoints(notificationId: string): Promise<Set<string>> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/notification_deliveries?notification_id=eq.${notificationId}&select=endpoint`,
    { headers: restHeaders() },
  );
  if (!response.ok) return new Set();
  const rows = (await response.json()) as { endpoint: string }[];
  return new Set(rows.map((row) => row.endpoint));
}

async function markNotificationDelivered(
  notificationId: string,
  endpoint: string,
): Promise<void> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/notification_deliveries?on_conflict=notification_id,endpoint`,
    {
      method: "POST",
      headers: restHeaders({
        Prefer: "resolution=ignore-duplicates,return=minimal",
      }),
      body: JSON.stringify({ notification_id: notificationId, endpoint }),
    },
  );
  if (!response.ok) {
    console.error("notification delivery record failed", response.status);
  }
}

/** Drops every subscription row for a dead endpoint (410/404). */
async function removeEndpoint(endpoint: string): Promise<void> {
  await fetch(
    `${SUPABASE_URL}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`,
    { method: "DELETE", headers: restHeaders() },
  );
}

async function pushNotificationToAll(
  notification: BroadcastNotification,
): Promise<BroadcastSummary> {
  const summary: BroadcastSummary = { sent: 0, failed: 0, removed: 0, devices: 0 };
  const endpoints = await allEndpoints();
  summary.devices = endpoints.length;
  if (endpoints.length === 0) {
    await markNotificationPushed(notification.id);
    return summary;
  }

  const delivered = await deliveredEndpoints(notification.id);
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    tag: `broadcast-${notification.id}`,
    url: notification.url,
  });

  for (const endpoint of endpoints) {
    if (delivered.has(endpoint.endpoint)) continue;
    try {
      await webpush.sendNotification(
        {
          endpoint: endpoint.endpoint,
          keys: { p256dh: endpoint.p256dh, auth: endpoint.auth },
        },
        payload,
        { TTL: 24 * 60 * 60 },
      );
      await markNotificationDelivered(notification.id, endpoint.endpoint);
      summary.sent += 1;
    } catch (error) {
      summary.failed += 1;
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await removeEndpoint(endpoint.endpoint);
        summary.removed += 1;
      } else {
        console.error("broadcast push failed", status ?? error);
      }
    }
  }

  await markNotificationPushed(notification.id);
  return summary;
}

async function markNotificationPushed(notificationId: string): Promise<void> {
  await fetch(`${SUPABASE_URL}/rest/v1/notifications?id=eq.${notificationId}`, {
    method: "PATCH",
    headers: restHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({ pushed_at: new Date().toISOString() }),
  });
}

async function pendingNotifications(): Promise<BroadcastNotification[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/notifications?pushed_at=is.null&select=id,title,body,url&order=created_at.asc&limit=20`,
    { headers: restHeaders() },
  );
  if (!response.ok) return [];
  return (await response.json()) as BroadcastNotification[];
}

async function broadcast(
  request: Request,
  body: Record<string, unknown>,
): Promise<Response> {
  if (!configureWebPush()) {
    return json(
      { error: { code: "not_configured", message: "Push is not configured." } },
      500,
    );
  }

  const token = bearerToken(request, body);
  if (!token) {
    return json(
      { error: { code: "unauthorized", message: "Sign in as an admin first." } },
      401,
    );
  }

  const input = readBroadcast(body);
  if (input instanceof Response) return input;

  const notification = await createNotificationAsAdmin(token, input);
  if (notification instanceof Response) return notification;

  const summary = await pushNotificationToAll({
    id: notification.id,
    ...input,
  });
  return json({ ok: true, notificationId: notification.id, ...summary });
}

async function drain(): Promise<Response> {
  if (!configureWebPush()) {
    return json(
      { error: { code: "not_configured", message: "VAPID keys are missing." } },
      500,
    );
  }

  const now = Date.now();
  const summary = { sent: 0, failed: 0, removed: 0, bookings: 0, notifications: 0 };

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

  /* Custom per-subscription reminders: each subscription has its own
   * reminder_minutes. Fetch upcoming bookings and check each subscription. */
  const customBookings = await fetchCustomDueBookings(now);
  for (const booking of customBookings) {
    const subscriptions = await subscriptionsFor(booking.id);
    if (subscriptions.length === 0) continue;
    summary.bookings += 1;

    for (const subscription of subscriptions) {
      if (!isCustomReminderDue(booking.starts_at, subscription.reminder_minutes, now)) continue;
      const delivered = await deliveredSubscriptionIds("custom", [subscription.id]);
      if (delivered.has(subscription.id)) continue;

      const message = reminderMessage(
        "custom",
        booking.starts_at,
        booking.shop?.timezone || "Asia/Colombo",
        booking.shop?.name || "your barbershop",
        subscription.reminder_minutes,
      );
      const payload = JSON.stringify({
        ...message,
        tag: `custom-${booking.id}`,
        url: APP_URL ? `${APP_URL}/find-booking` : "/find-booking",
      });

      try {
        await webpush.sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 15 * 60 },
        );
        await markDelivered(subscription.id, "custom");
        summary.sent += 1;
      } catch (error) {
        summary.failed += 1;
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await removeSubscription(subscription.id);
          summary.removed += 1;
        } else {
          console.error("custom push send failed", status ?? error);
        }
      }
    }
  }

  /* Safety net: flush broadcasts whose immediate send failed or that were
   * inserted directly through the database RPC. */
  for (const notification of await pendingNotifications()) {
    const result = await pushNotificationToAll(notification);
    summary.sent += result.sent;
    summary.failed += result.failed;
    summary.removed += result.removed;
    summary.notifications += 1;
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

  if (body.action === "broadcast") return broadcast(request, body);
  if (body.action === "subscribe") return subscribe(body);
  if (body.action === "unsubscribe") return unsubscribe(body);
  if (body.action === "update_reminder") return updateReminder(body);

  return json(
    { error: { code: "validation_error", message: "Unknown action." } },
    400,
  );
});
