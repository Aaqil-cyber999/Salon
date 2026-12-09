import { useEffect } from "react";
import { registerSW } from "virtual:pwa-register";

/*
 * PWA update orchestration
 * -----------------------
 * The generated service worker is registered in "prompt" mode: a new deploy
 * installs and waits, but never takes over a page on its own. This module is
 * the only place that decides when it is safe to activate it and reload.
 *
 * A reload is postponed while the customer has unsaved text in a form, while a
 * multi-step flow is active, or while a write request is in flight. That keeps
 * an update from eating a booking form or a request to create a booking.
 */

const CHECK_INTERVAL = 15 * 60 * 1000;
const FIRST_CHECK_DELAY = 5 * 1000;
const QUIET_PERIOD = 1500;
const SUBMIT_WINDOW = 10 * 1000;

type UpdateSnapshot = {
  available: boolean;
  blocked: boolean;
  applying: boolean;
};

const listeners = new Set<() => void>();
const dirtyFields = new Set<Element>();
const activeGuards = new Set<symbol>();
const inFlightWrites = new Set<symbol>();

let initialized = false;
let updateAvailable = false;
let applying = false;
let lastActivityAt = 0;
let lastSubmittedForm: HTMLFormElement | null = null;
let lastSubmitAt = 0;
let evaluateTimer: number | undefined;

let snapshot: UpdateSnapshot = {
  available: false,
  blocked: false,
  applying: false,
};
let snapshotSignature = "";

export function subscribePwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPwaUpdateSnapshot(): UpdateSnapshot {
  return snapshot;
}

/** Keeps an update deferred while a multi-step flow is in progress. */
export function usePwaUpdateGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const guard = Symbol("pwa-update-guard");
    activeGuards.add(guard);
    refresh();
    scheduleEvaluate();
    return () => {
      activeGuards.delete(guard);
      refresh();
      scheduleEvaluate();
    };
  }, [active]);
}

function refresh(): void {
  const blocked = isBlocked();
  const next = {
    available: updateAvailable,
    blocked,
    applying,
  };
  const signature = `${next.available}|${next.blocked}|${next.applying}`;
  if (signature === snapshotSignature) return;
  snapshotSignature = signature;
  snapshot = next;
  for (const listener of listeners) listener();
}

function pruneDirtyFields(): void {
  for (const field of dirtyFields) {
    if (!field.isConnected) dirtyFields.delete(field);
  }
}

function isBlocked(): boolean {
  pruneDirtyFields();
  return (
    dirtyFields.size > 0 ||
    activeGuards.size > 0 ||
    inFlightWrites.size > 0
  );
}

function scheduleEvaluate(delay = 0): void {
  if (typeof window === "undefined") return;
  window.clearTimeout(evaluateTimer);
  evaluateTimer = window.setTimeout(evaluateUpdate, delay);
}

/** Sends SKIP_WAITING and resolves once the new worker controls this page. */
function activateWaitingWorker(): Promise<void> {
  return new Promise((resolve) => {
    void navigator.serviceWorker.getRegistration().then((registration) => {
      const waiting = registration?.waiting;
      if (!waiting) {
        resolve();
        return;
      }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      navigator.serviceWorker.addEventListener("controllerchange", finish, {
        once: true,
      });
      waiting.postMessage({ type: "SKIP_WAITING" });
      /* Navigation activates a waiting worker even if the message is lost. */
      window.setTimeout(finish, 3000);
    });
  });
}

function evaluateUpdate(): void {
  refresh();
  if (!updateAvailable || applying) return;
  if (isBlocked()) return;

  const quietFor = Date.now() - lastActivityAt;
  if (quietFor < QUIET_PERIOD) {
    scheduleEvaluate(QUIET_PERIOD - quietFor);
    return;
  }

  applying = true;
  refresh();
  void activateWaitingWorker()
    .then(() => {
      window.location.reload();
    })
    .catch(() => {
      applying = false;
      refresh();
    });
}

function dirtyOwner(target: EventTarget | null): Element | null {
  if (!(target instanceof HTMLElement)) return null;

  const input = target instanceof HTMLInputElement ? target : null;
  const textarea = target instanceof HTMLTextAreaElement ? target : null;
  const select = target instanceof HTMLSelectElement ? target : null;
  if (!input && !textarea && !select && !target.isContentEditable) return null;

  if (input && (input.disabled || input.readOnly || input.type === "hidden")) {
    return null;
  }
  if (textarea && (textarea.disabled || textarea.readOnly)) return null;
  if (select && select.disabled) return null;

  return target.closest("form") ?? target;
}

function markDirty(event: Event): void {
  const owner = dirtyOwner(event.target);
  if (!owner) return;

  lastActivityAt = Date.now();

  /* Fields in a real form stay dirty until that form is submitted
   * successfully, reset, or unmounted. A loose search/filter box only matters
   * while the customer is typing in it, so it clears on blur. */
  if (owner instanceof HTMLFormElement) {
    dirtyFields.add(owner);
  } else {
    if (document.activeElement === event.target) {
      dirtyFields.add(owner);
    } else if (
      (event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement) &&
      event.target.value === ""
    ) {
      dirtyFields.delete(owner);
    }
  }

  refresh();
  if (updateAvailable) scheduleEvaluate();
}

function markCleanOnBlur(event: Event): void {
  const owner = dirtyOwner(event.target);
  if (!owner || owner instanceof HTMLFormElement) return;
  dirtyFields.delete(owner);
  refresh();
  if (updateAvailable) scheduleEvaluate();
}

function clearFormDirty(form: HTMLFormElement): void {
  dirtyFields.delete(form);
  for (const field of dirtyFields) {
    if (form.contains(field)) dirtyFields.delete(field);
  }
}

function beginWrite(): (ok: boolean) => void {
  const id = Symbol("pwa-write");
  const form =
    lastSubmittedForm &&
    Date.now() - lastSubmitAt <= SUBMIT_WINDOW &&
    lastSubmittedForm.isConnected
      ? lastSubmittedForm
      : null;
  inFlightWrites.add(id);
  lastActivityAt = Date.now();
  refresh();
  if (updateAvailable) scheduleEvaluate();

  let finished = false;
  return (ok: boolean) => {
    if (finished) return;
    finished = true;
    inFlightWrites.delete(id);

    if (ok && form?.isConnected) {
      clearFormDirty(form);
    }

    lastActivityAt = Date.now();
    refresh();
    if (updateAvailable) scheduleEvaluate();
  };
}

function installActivityTracking(): void {
  document.addEventListener("input", markDirty, true);
  document.addEventListener("change", markDirty, true);
  document.addEventListener("focusout", markCleanOnBlur, true);

  document.addEventListener(
    "submit",
    (event) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      lastSubmittedForm = event.target;
      lastSubmitAt = Date.now();
    },
    true,
  );

  document.addEventListener(
    "reset",
    (event) => {
      if (!(event.target instanceof HTMLFormElement)) return;
      clearFormDirty(event.target);
      refresh();
      if (updateAvailable) scheduleEvaluate();
    },
    true,
  );

  /* Forms unmount on SPA navigation without firing input/change. Re-evaluate
   * when the DOM changes so an update can proceed once the form is gone. */
  const observer = new MutationObserver(() => {
    if (!updateAvailable) return;
    scheduleEvaluate(50);
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  /* All hosted writes (API, Supabase RPCs, auth) go through fetch. Tracking at
   * this level means even a write outside `lib/api.ts` can delay an update. */
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
      return nativeFetch(input, init);
    }

    const finish = beginWrite();
    return nativeFetch(input, init).then(
      (response) => {
        finish(response.ok);
        return response;
      },
      (error: unknown) => {
        finish(false);
        throw error;
      },
    );
  };
}

function installUpdateChecks(): void {
  const check = () => {
    if (document.visibilityState !== "visible") return;
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {
        /* Offline or a transient network failure: the next check retries. */
      });
  };

  window.setInterval(check, CHECK_INTERVAL);
  window.setTimeout(check, FIRST_CHECK_DELAY);
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
}

/**
 * Registers the one service worker used by the app and starts safely applying
 * new versions. Safe to call once, from the application entry point.
 */
export function initPwaUpdates(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  /*
   * In browsers without service workers the app still runs normally. There is
   * no update to wait for, so no need to wrap fetch or install listeners.
   */
  if (!("serviceWorker" in navigator)) return;

  installActivityTracking();

  registerSW({
    immediate: true,
    onNeedRefresh: () => {
      updateAvailable = true;
      refresh();
      scheduleEvaluate();
    },
    onRegisteredSW: (_swUrl, registration) => {
      if (!registration) return;
      installUpdateChecks();
      /* An update may already have been published while the app was closed. */
      window.setTimeout(() => {
        void registration.update().catch(() => undefined);
      }, FIRST_CHECK_DELAY);
    },
    onRegisterError: () => {
      /* Registration retries on the next visit; normal browsing is unaffected. */
    },
  });
}
