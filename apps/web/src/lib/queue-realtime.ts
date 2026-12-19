import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabase, staticSupabaseMode, supabaseConfigured } from "./supabase";

const API_BASE =
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";

/**
 * Live queue notifications.
 *
 * In hosted (static Supabase) mode, the database broadcasts a tiny
 * `queue-updated` event on a shop-scoped channel whenever a booking, barber,
 * or walk-in setting changes. In API mode, the server pushes the same event
 * over Server-Sent Events (`/public/queue-events/:shopId`).
 *
 * The payload never carries customer details; dashboards and public pages
 * refetch through their normal queries/RPCs.
 */
export const queueRealtimeAvailable = !staticSupabaseMode || supabaseConfigured;

/** Polling interval kept as a safety net. */
export const queuePollMs = queueRealtimeAvailable ? 60_000 : 20_000;

const DEBOUNCE_MS = 150;

type Listener = () => void;

type Entry = {
  channel: RealtimeChannel | null;
  eventSource: EventSource | null;
  listeners: Set<Listener>;
  timer: ReturnType<typeof setTimeout> | undefined;
  teardown: ReturnType<typeof setTimeout> | undefined;
  lastUpdatedAt: string;
  missedWhileHidden: boolean;
};

const entries = new Map<string, Entry>();

/* Hidden tabs keep their subscription but skip the refetch until visible
 * again, then catch up immediately. */
function onScreen(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

function flushMissed(): void {
  if (!onScreen()) return;
  for (const entry of entries.values()) {
    if (!entry.missedWhileHidden) continue;
    entry.missedWhileHidden = false;
    for (const listener of entry.listeners) listener();
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", flushMissed);
}
if (typeof window !== "undefined") {
  window.addEventListener("focus", flushMissed);
}

function scheduleNotify(entry: Entry, updatedAt: string): void {
  /* The trigger can fire several times for one change (and a reconnect
   * can replay); only a new timestamp deserves a refetch. */
  if (updatedAt && updatedAt === entry.lastUpdatedAt) return;
  entry.lastUpdatedAt = updatedAt;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    entry.timer = undefined;
    if (!onScreen()) {
      entry.missedWhileHidden = true;
      return;
    }
    entry.missedWhileHidden = false;
    for (const listener of entry.listeners) listener();
  }, DEBOUNCE_MS);
}

function createEntry(topic: string, streamPath: string | null): Entry {
  const entry: Entry = {
    channel: null,
    eventSource: null,
    listeners: new Set(),
    timer: undefined,
    teardown: undefined,
    lastUpdatedAt: "",
    missedWhileHidden: false,
  };
  entries.set(topic, entry);

  if (staticSupabaseMode) {
    void (async () => {
      const supabase = await getSupabase().catch(() => null);
      /* The page may have unmounted (and the entry been dropped) meanwhile. */
      if (!supabase || entries.get(topic) !== entry) return;
      const channel = supabase.channel(topic, {
        config: { private: true, broadcast: { self: false } },
      });
      entry.channel = channel;
      channel
        .on("broadcast", { event: "queue-updated" }, (message) => {
          const updatedAt =
            typeof message.payload?.updatedAt === "string"
              ? message.payload.updatedAt
              : "";
          scheduleNotify(entry, updatedAt);
        })
        .subscribe((status) => {
          /* Runs on first join and after every reconnect: catch up at once. */
          if (status === "SUBSCRIBED" && onScreen()) {
            for (const listener of entry.listeners) listener();
          }
        });
    })();
  } else if (streamPath && typeof EventSource !== "undefined") {
    const source = new EventSource(`${API_BASE}${streamPath}`);
    entry.eventSource = source;
    let openedOnce = false;
    source.addEventListener("queue-updated", (event) => {
      let updatedAt = "";
      try {
        const parsed = JSON.parse((event as MessageEvent<string>).data) as {
          updatedAt?: unknown;
        };
        if (typeof parsed.updatedAt === "string") updatedAt = parsed.updatedAt;
      } catch {
        // Ignore malformed payload and still trigger a refresh.
      }
      scheduleNotify(entry, updatedAt);
    });
    source.onopen = () => {
      /* On reconnect, catch up immediately in case an event was missed. */
      if (openedOnce && onScreen()) {
        for (const listener of entry.listeners) listener();
      }
      openedOnce = true;
    };
  }

  return entry;
}

function subscribeTopic(
  topic: string,
  streamPath: string | null,
  listener: Listener,
): () => void {
  const entry = entries.get(topic) ?? createEntry(topic, streamPath);
  if (entry.teardown) {
    clearTimeout(entry.teardown);
    entry.teardown = undefined;
  }
  entry.listeners.add(listener);
  return () => {
    const current = entries.get(topic);
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size > 0) return;
    /* Keep the joined channel briefly so a remount (or moving between the
     * shop and walk-in pages) reuses it instead of rejoining. */
    current.teardown = setTimeout(() => {
      if (current.listeners.size > 0) return;
      entries.delete(topic);
      if (current.timer) clearTimeout(current.timer);
      if (current.eventSource) current.eventSource.close();
      const channel = current.channel;
      if (channel) void getSupabase().then((client) => client?.removeChannel(channel));
    }, 10_000);
  };
}

/** Share one channel/stream per shop: several components can listen without
 * opening duplicate subscriptions. */
export function subscribeQueueUpdates(shopId: string, listener: Listener): () => void {
  if (!queueRealtimeAvailable || !shopId) return () => {};
  return subscribeTopic(
    `queue:${shopId}`,
    `/public/queue-events/${encodeURIComponent(shopId)}`,
    listener,
  );
}

export function useQueueRealtime(
  shopId: string | null | undefined,
  enabled: boolean,
  onUpdate: () => void,
): void {
  const handler = useRef(onUpdate);
  handler.current = onUpdate;
  useEffect(() => {
    if (!enabled || !shopId) return;
    return subscribeQueueUpdates(shopId, () => handler.current());
  }, [shopId, enabled]);
}

/* Superadmin screens watch every shop. The same trigger also sends on this
 * platform topic, which only platform admins may read. */
const PLATFORM_TOPIC = "queue:platform";
export const platformRealtimeAvailable = staticSupabaseMode && supabaseConfigured;

export function usePlatformRealtime(enabled: boolean, onUpdate: () => void): void {
  const handler = useRef(onUpdate);
  handler.current = onUpdate;
  useEffect(() => {
    if (!enabled || !platformRealtimeAvailable) return;
    return subscribeTopic(PLATFORM_TOPIC, null, () => handler.current());
  }, [enabled]);
}
