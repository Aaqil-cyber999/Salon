import { useEffect, useState, useSyncExternalStore } from "react";
import {
  applyPwaUpdate,
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from "../lib/pwa-update";
import { Button } from "./ui";
import { RefreshIcon, XIcon } from "./icons";

/**
 * Popup shown when a new deploy is installed and waiting. Nothing reloads on
 * its own: the user taps "Reload", so a booking form or a write in progress
 * is never discarded without consent.
 */
export function UpdateNotice() {
  const state = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
    getPwaUpdateSnapshot,
  );
  const [dismissed, setDismissed] = useState(false);
  const open = state.available && !state.applying && !dismissed;

  useEffect(() => {
    if (!state.available) setDismissed(false);
  }, [state.available]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDismissed(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-update-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4 backdrop-blur-[2px]"
    >
      <div className="relative w-full max-w-sm animate-pop-in rounded-2xl border border-ink-100 bg-paper p-5 text-center shadow-lift">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Later"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700"
        >
          <XIcon size={15} />
        </button>
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl accent-soft accent-text">
          <RefreshIcon size={22} />
        </span>
        <h2
          id="pwa-update-title"
          className="mt-3 text-base font-semibold text-ink-950"
        >
          Update ready
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-600">
          {state.blocked
            ? "A new version is ready. Finish what you're typing, then reload to update."
            : "A new version of the app is ready. Reload to get the latest version."}
        </p>
        <div className="mt-4 flex gap-2">
          <Button
            variant="secondary"
            className="flex-1"
            onClick={() => setDismissed(true)}
          >
            Later
          </Button>
          <Button
            variant="accent"
            className="flex-1"
            onClick={() => applyPwaUpdate()}
          >
            <RefreshIcon size={16} /> Reload
          </Button>
        </div>
      </div>
    </div>
  );
}
