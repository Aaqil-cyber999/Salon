import { useEffect } from "react";
import { registerSW } from "virtual:pwa-register";

/*
 * PWA update orchestration
 * -----------------------
 * The generated service worker is registered in "prompt" mode: a new deploy
 * installs and waits, and never takes over a page on its own. The popup in
 * UpdateNotice tells the user a new version is ready and reloads only when
 * they tap "Reload".
 *
 * Dirty forms and in-flight writes are still tracked so the popup can warn
 * that reloading now would discard what they are doing.
 */

const CHECK_INTERVAL = 2 * 60 * 1000;
const FIRST_CHECK_DELAY = 5 * 1000;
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
let watchingRegistration = false;
let lastSubmittedForm: HTMLFormElement | null = null;
let lastSubmitAt = 0;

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

/** Keeps the popup advisory while a multi-step flow is in progress. */
export function usePwaUpdateGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const guard = Symbol("pwa-update-guard");
    activeGuards.add(guard);
    refresh();
    return () => {
      activeGuards.delete(guard);
      refresh();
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

/** Activates the waiting worker and reloads; called by the update popup. */
export function applyPwaUpdate(): void {
  if (!updateAvailable || applying) return;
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
}

function markCleanOnBlur(event: Event): void {
  const owner = dirtyOwner(event.target);
  if (!owner || owner instanceof HTMLFormElement) return;
  dirtyFields.delete(owner);
  refresh();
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
  refresh();

  let finished = false;
  return (ok: boolean) => {
    if (finished) return;
    finished = true;
    inFlightWrites.delete(id);

    if (ok && form?.isConnected) {
      clearFormDirty(form);
    }

    refresh();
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
    },
    true,
  );

  /* All hosted writes (API, Supabase RPCs, auth) go through fetch. Tracking at
   * this level means even a write outside `lib/api.ts` marks the page as busy
   * in the update popup's hint. */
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

function markUpdateAvailable(): void {
  if (updateAvailable) return;
  updateAvailable = true;
  refresh();
}

/* A waiting worker is always an update over an active one; the first install
 * activates immediately and never waits. */
function surfaceWaitingWorker(
  registration: ServiceWorkerRegistration | null,
): void {
  if (!registration?.waiting) return;
  if (!registration.active) return;
  markUpdateAvailable();
}

/*
 * workbox-window (behind virtual:pwa-register) treats any update found more
 * than a minute after registration as "external" and stops emitting its
 * waiting event, so the popup would silently never appear for long-lived
 * tabs. Watch the registration directly instead.
 */
function watchRegistration(registration: ServiceWorkerRegistration): void {
  if (watchingRegistration) return;
  watchingRegistration = true;

  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    if (!worker) return;
    const onStateChange = () => {
      if (worker.state === "installed") surfaceWaitingWorker(registration);
    };
    worker.addEventListener("statechange", onStateChange);
    if (worker.state === "installed") surfaceWaitingWorker(registration);
  });

  surfaceWaitingWorker(registration);
}

function installUpdateChecks(): void {
  const check = () => {
    if (document.visibilityState !== "visible") return;
    void navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (!registration) return;
        watchRegistration(registration);
        surfaceWaitingWorker(registration);
        return registration.update();
      })
      .then(() => navigator.serviceWorker.getRegistration())
      .then((registration) => surfaceWaitingWorker(registration ?? null))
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
 * Registers the one service worker used by the app and surfaces waiting
 * updates. Safe to call once, from the application entry point.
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
      markUpdateAvailable();
    },
    onRegisteredSW: (_swUrl, registration) => {
      if (!registration) return;
      /* Surface a deploy that completed while the app was closed (the new
       * worker is already waiting), then keep watching for later ones. */
      watchRegistration(registration);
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
