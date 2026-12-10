import { useEffect, useState, useSyncExternalStore } from "react";
import {
  applyPwaUpdate,
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from "../lib/pwa-update";
import { Button } from "./ui";
import { XIcon } from "./icons";

/**
 * A visible prompt when a new deploy is installed and waiting. Nothing reloads
 * on its own: the customer taps "Reload", so a booking form or a write in
 * progress is never discarded without consent.
 */
export function UpdateNotice() {
  const state = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
    getPwaUpdateSnapshot,
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!state.available) setDismissed(false);
  }, [state.available]);

  if (!state.available || state.applying || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="safe-float-x pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md"
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-ink-200 bg-paper/95 px-3.5 py-2.5 shadow-lift backdrop-blur">
        <span className="block h-2 w-2 shrink-0 rounded-full bg-brand-500" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-ink-900">Update ready</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
            {state.blocked
              ? "Finish what you're typing, then reload to update."
              : "Reload to get the latest version."}
          </p>
        </div>
        <Button size="sm" variant="accent" onClick={() => applyPwaUpdate()}>
          Reload
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notice"
          className="-my-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition hover:bg-ink-100 hover:text-ink-700"
        >
          <XIcon size={14} />
        </button>
      </div>
    </div>
  );
}
