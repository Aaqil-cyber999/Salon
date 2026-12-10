import { useEffect, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { staticSupabaseMode, supabase } from "./supabase";

/**
 * Live queue notifications.
 *
 * The database broadcasts a tiny `queue-updated` event (shop id + timestamp)
 * on a shop-scoped channel whenever a booking, barber or walk-in setting
 * changes. The payload never carries customer details, so even a leaked
 * event tells nothing private. Everything the customer sees is still fetched
 * through the existing public queue / ticket RPCs.
 *
 * The subscription is only available in the hosted (static Supabase) build;
 * API mode keeps its 20-second polling.
 */
export const queueRealtimeAvailable = staticSupabaseMode && Boolean(supabase);

/** Polling interval kept as a safety net (and the only refresh in API mode). */
export const queuePollMs = queueRealtimeAvailable ? 60_000 : 20_000;

const DEBOUNCE_MS = 1_500;

type Listener = () => void;

type Entry = {
  channel: RealtimeChannel;
  listeners: Set<Listener>;
  timer: ReturnType<typeof setTimeout> | undefined;
  teardown: ReturnType<typeof setTimeout> | undefined;
  lastUpdatedAt: string;
};

const entries = new Map<string, Entry>();

/* Hidden tabs keep their subscription but skip the refetch: the focus
 * handler catches them up when the customer comes back. */
function onScreen(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

function createEntry(shopId: string): Entry | null {
  if (!supabase) return null;
  const topic = `queue:${shopId}`;
  const entry: Entry = {
    channel: supabase.channel(topic, {
      config: { private: true, broadcast: { self: false } },
    }),
    listeners: new Set(),
    timer: undefined,
    teardown: undefined,
    lastUpdatedAt: "",
  };
  entry.channel
    .on("broadcast", { event: "queue-updated" }, (message) => {
      const updatedAt =
        typeof message.payload?.updatedAt === "string"
          ? message.payload.updatedAt
          : "";
      /* The trigger can fire several times for one change (and a reconnect
       * can replay); only a new timestamp deserves a refetch. */
      if (updatedAt && updatedAt === entry.lastUpdatedAt) return;
      entry.lastUpdatedAt = updatedAt;
      if (entry.timer) clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        entry.timer = undefined;
        if (!onScreen()) return;
        for (const listener of entry.listeners) listener();
      }, DEBOUNCE_MS);
    })
    .subscribe((status) => {
      /* Runs on first join and after every reconnect: catch up at once. */
      if (status === "SUBSCRIBED" && onScreen()) {
        for (const listener of entry.listeners) listener();
      }
    });
  entries.set(topic, entry);
  return entry;
}

/** Share one channel per shop: several components can listen without opening
 * duplicate subscriptions. */
export function subscribeQueueUpdates(shopId: string, listener: Listener): () => void {
  if (!queueRealtimeAvailable || !shopId) return () => {};
  const topic = `queue:${shopId}`;
  const entry = entries.get(topic) ?? createEntry(shopId);
  if (!entry) return () => {};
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
      void supabase?.removeChannel(current.channel);
    }, 10_000);
  };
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
