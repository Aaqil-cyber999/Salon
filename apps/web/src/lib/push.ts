import { readAllManageTokens } from "./manage-tokens";
import { supabaseAnonKey, supabaseUrl } from "./supabase";

/* Web Push for appointment reminders. The subscription is device-level; the
 * Edge Function binds it to bookings whose manage tokens this device holds. */

const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? "";

export type PushPermission = NotificationPermission | "unsupported";

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function pushConfigured(): boolean {
  return Boolean(VAPID_PUBLIC_KEY && supabaseUrl && supabaseAnonKey);
}

export function pushPermission(): PushPermission {
  return pushSupported() ? Notification.permission : "unsupported";
}

function urlBase64ToUint8Array(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const normalized = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(normalized);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return buffer;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error("Notifications are still starting. Try again in a moment.")),
      ms,
    );
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Notifications are not supported in this browser.");
  }
  return withTimeout(navigator.serviceWorker.ready, 10_000);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    const registration = await activeRegistration();
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function callPushFunction(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const url = supabaseUrl?.replace(/\/+$/, "");
  const key = supabaseAnonKey;
  if (!url || !key) {
    throw new Error("Notifications are not set up for this app yet.");
  }
  const response = await fetch(`${url}/functions/v1/booking-push`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: key,
    },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string } }
    | null;
  if (!response.ok) {
    throw new Error(
      data?.error?.message ?? "We could not turn on reminders. Please try again.",
    );
  }
  return (data ?? {}) as Record<string, unknown>;
}

export async function hasPushSubscription(): Promise<boolean> {
  return (await currentSubscription()) !== null;
}

export async function enableReminders(
  tokens: string[],
  reminderMinutes = 60,
): Promise<{ enabled: number; skipped: number }> {
  if (!pushConfigured()) {
    throw new Error("Notifications are not set up for this app yet.");
  }
  if (!pushSupported()) {
    throw new Error(
      "This browser cannot show notifications. On iPhone, add this site to your Home Screen first.",
    );
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Notifications are blocked. Allow them in your browser settings to get reminders.",
    );
  }

  const registration = await activeRegistration();
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));

  const result = await callPushFunction({
    action: "subscribe",
    bookingTokens: tokens,
    subscription: subscription.toJSON(),
    reminderMinutes,
  });

  return {
    enabled: Number(result.enabled ?? 0),
    skipped: Number(result.skipped ?? 0),
  };
}

export async function updateReminderTime(
  tokens: string[],
  reminderMinutes: number,
): Promise<{ updated: number }> {
  const result = await callPushFunction({
    action: "update_reminder",
    bookingTokens: tokens,
    reminderMinutes,
  });
  return { updated: Number(result.updated ?? 0) };
}

export async function disableReminders(tokens: string[]): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await callPushFunction({
    action: "unsubscribe",
    bookingTokens: tokens,
    subscription: subscription.toJSON(),
  });
  await subscription.unsubscribe();
}

export function storedBookingTokens(): string[] {
  return readAllManageTokens().map((entry) => entry.token);
}

/* ------------------------------------------------------------------------- */
/* Broadcast notification inbox                                             */
/* ------------------------------------------------------------------------- */

export type InboxNotification = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
};

const SEEN_KEY = "bookbarber:notifications:seen";

type NotificationRow = {
  id: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
};

function restHeaders(token: string): Record<string, string> {
  return { apikey: token, Authorization: `Bearer ${token}` };
}

/** Broadcasts are public to read so the bell works on anonymous pages. */
export async function fetchNotifications(limit = 20): Promise<InboxNotification[]> {
  if (!supabaseUrl || !supabaseAnonKey) return [];
  const url = supabaseUrl.replace(/\/+$/, "");
  const response = await fetch(
    `${url}/rest/v1/notifications?select=id,title,body,url,created_at&order=created_at.desc&limit=${Math.max(1, Math.min(50, limit))}`,
    { headers: restHeaders(supabaseAnonKey) },
  );
  if (!response.ok) return [];
  const rows = (await response.json().catch(() => [])) as NotificationRow[];
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    url: row.url || "/",
    createdAt: row.created_at,
  }));
}

export function lastSeenNotificationAt(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function markNotificationsSeen(createdAt: string | null): void {
  if (!createdAt) return;
  try {
    window.localStorage.setItem(SEEN_KEY, createdAt);
  } catch {
    /* private mode — the dot simply stays until the next visit */
  }
}

export type BroadcastResult = {
  notificationId: string;
  sent: number;
  failed: number;
  removed: number;
  devices: number;
};

/** Admin-only: store the notice and push it to every subscribed device. */
export async function sendBroadcastNotification(
  input: { title: string; body: string; url: string },
  accessToken: string,
): Promise<BroadcastResult> {
  const url = supabaseUrl?.replace(/\/+$/, "");
  const key = supabaseAnonKey;
  if (!url || !key) {
    throw new Error("Notifications are not set up for this app yet.");
  }
  if (!accessToken) {
    throw new Error("Sign in again to send a notification.");
  }

  const response = await fetch(`${url}/functions/v1/booking-push`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: key,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ action: "broadcast", ...input }),
  });
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string }; notificationId?: string }
    | null;
  if (!response.ok) {
    throw new Error(
      data?.error?.message ?? "Could not send the notification. Please try again.",
    );
  }
  return data as BroadcastResult;
}
