import { useSyncExternalStore } from "react";
import { onlineManager } from "@tanstack/react-query";
import { ApiError } from "./api-error";
import { queryClient } from "./query";

/**
 * Connection monitor
 * ------------------
 * Device offline/online comes from the browser (works on Android, iOS,
 * desktop and an installed PWA). A Supabase failure while the device still
 * has internet is reported separately: it only appears when a query actually
 * fails with a transport error, and clears as soon as any query succeeds.
 */
export type ConnectionPhase = "online" | "offline" | "server" | "restored";

export type ConnectionSnapshot = { phase: ConnectionPhase; online: boolean };

const listeners = new Set<() => void>();

let online = typeof navigator === "undefined" ? true : navigator.onLine;
let phase: ConnectionPhase = online ? "online" : "offline";
let snapshot: ConnectionSnapshot = { phase, online };

let started = false;
let offlineTimer: ReturnType<typeof setTimeout> | undefined;
let restoredTimer: ReturnType<typeof setTimeout> | undefined;

/* A blink shorter than this (switching Wi-Fi networks, a tunnel) never
 * reaches the screen, so customers are not nagged by one-second flaps. */
const OFFLINE_GRACE_MS = 700;
const RESTORED_MS = 3_000;

function setPhase(next: ConnectionPhase) {
  if (phase === next) return;
  phase = next;
  snapshot = { phase, online };
  for (const listener of listeners) listener();
}

function setOnlineState(next: boolean) {
  if (online === next) return;
  online = next;
  snapshot = { phase, online };
  for (const listener of listeners) listener();
}

function scheduleRestoredEnd() {
  if (restoredTimer) clearTimeout(restoredTimer);
  restoredTimer = setTimeout(() => {
    restoredTimer = undefined;
    if (phase === "restored") setPhase("online");
  }, RESTORED_MS);
}

/** Refresh exactly the live-queue data that may have gone stale while the
 * device was offline. Other screens refetch through React Query's own
 * reconnect handling. */
function refreshQueueData() {
  for (const queryKey of [
    ["public-queue"],
    ["public-walkin-status"],
    ["live-my-barber"],
  ]) {
    void queryClient.invalidateQueries({ queryKey, refetchType: "active" });
  }
}

function handleOffline() {
  setOnlineState(false);
  if (phase === "offline") return;
  if (restoredTimer) {
    clearTimeout(restoredTimer);
    restoredTimer = undefined;
  }
  if (offlineTimer) return;
  offlineTimer = setTimeout(() => {
    offlineTimer = undefined;
    /* Back before the grace period ended: treat it as a blink. */
    if (navigator.onLine) {
      handleOnline();
      return;
    }
    setPhase("offline");
  }, OFFLINE_GRACE_MS);
}

function handleOnline() {
  const wasOffline = !online;
  const showedOffline = phase === "offline";
  setOnlineState(true);
  if (offlineTimer) {
    clearTimeout(offlineTimer);
    offlineTimer = undefined;
  }
  if (!wasOffline) {
    if (phase === "restored") scheduleRestoredEnd();
    return;
  }
  refreshQueueData();
  /* A blink too short to show the offline notice also stays silent. */
  if (showedOffline) {
    setPhase("restored");
    scheduleRestoredEnd();
  }
}

function handleServerDown() {
  if (!navigator.onLine || phase === "offline" || phase === "server") return;
  if (restoredTimer) {
    clearTimeout(restoredTimer);
    restoredTimer = undefined;
  }
  setPhase("server");
}

function handleReachable() {
  if (phase !== "server") return;
  setPhase("restored");
  scheduleRestoredEnd();
}

/* Both clients label a failed fetch as status 0. The hosted adapter also
 * reuses that status for PostgREST errors, so check the underlying transport
 * message it attaches before blaming the network. */
export function isConnectivityError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (!(error instanceof ApiError) || error.status !== 0) return false;
  const transport = (error.details as { transportMessage?: string } | undefined)
    ?.transportMessage;
  if (transport === undefined) return true;
  return /failed to fetch|load failed|networkerror|network error|fetch failed|timed out|offline/i.test(
    transport,
  );
}

function syncFromNavigator() {
  if (navigator.onLine) handleOnline();
  else handleOffline();
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;

  /* Keep React Query's pause/resume in step with the same events, so
   * queries resume and refetch as soon as the device is back. */
  onlineManager.setEventListener((setOnline) => {
    const onOnline = () => {
      setOnline(true);
      handleOnline();
    };
    const onOffline = () => {
      setOnline(false);
      handleOffline();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  });

  /* Mobile browsers can miss events fired while the tab was frozen; resync
   * whenever the app comes back to the foreground. */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncFromNavigator();
  });
  window.addEventListener("focus", syncFromNavigator);

  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || !event.action) return;
    if (event.action.type === "success") handleReachable();
    else if (event.action.type === "error" && online) {
      if (isConnectivityError(event.action.error)) handleServerDown();
    }
  });
}

if (typeof window !== "undefined") start();

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): ConnectionSnapshot {
  return snapshot;
}

export function useConnection(): ConnectionSnapshot {
  return useSyncExternalStore(subscribeConnection, getSnapshot, getSnapshot);
}

/** Used by the notice's Retry button: re-run whatever is on screen now. */
export async function retryConnection(): Promise<void> {
  await queryClient.refetchQueries({ type: "active" });
}
