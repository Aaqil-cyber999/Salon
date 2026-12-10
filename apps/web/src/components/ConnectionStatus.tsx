import { useState } from "react";
import { useLocation } from "react-router-dom";
import { retryConnection, useConnection } from "../lib/connection";
import { useI18n } from "../lib/i18n";
import { cn } from "../lib/cn";
import { AlertIcon, CheckIcon } from "./icons";

/**
 * One slim status pill for the whole app. It is a state indicator, not a
 * stream of toasts: it appears once when the device drops offline, once when
 * the server is unreachable, and briefly confirms a recovery.
 */
export function ConnectionStatus() {
  const { t } = useI18n();
  const location = useLocation();
  const { phase } = useConnection();
  const [retrying, setRetrying] = useState(false);

  if (phase === "online") return null;

  const queuePage = /^\/(shop|walkin)(\/|$)/.test(location.pathname);

  const tone =
    phase === "offline"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : phase === "server"
        ? "border-ink-200 bg-paper text-ink-800"
        : "border-brand-200 bg-brand-50 text-brand-800";

  const title =
    phase === "offline"
      ? t("You're offline.")
      : phase === "server"
        ? t("We can't reach the server.")
        : t("Connection restored");

  const description =
    phase === "offline"
      ? queuePage
        ? t(
            "Check your internet connection. Live queue information may be out of date.",
          )
        : t("Check your internet connection.")
      : phase === "server"
        ? t("Live updates are paused. Check your connection and try again.")
        : null;

  const onRetry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await retryConnection();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[55] flex justify-center px-4 sm:top-[calc(1rem+env(safe-area-inset-top))]">
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border px-4 py-3 shadow-lift motion-safe:animate-fade-up",
          tone,
        )}
      >
        <span className="mt-0.5 shrink-0">
          {phase === "offline" ? (
            <WifiOffIcon size={18} />
          ) : phase === "server" ? (
            <AlertIcon size={18} />
          ) : (
            <CheckIcon size={18} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{title}</p>
          {description ? (
            <p className="mt-0.5 text-xs leading-snug opacity-80">{description}</p>
          ) : null}
          {phase === "server" ? (
            <button
              type="button"
              onClick={() => void onRetry()}
              disabled={retrying}
              className="mt-2 inline-flex h-8 items-center rounded-lg bg-ink-950/5 px-3 text-xs font-semibold transition hover:bg-ink-950/10 active:scale-[0.97] disabled:opacity-60 motion-reduce:active:scale-100"
            >
              {retrying ? t("Retrying…") : t("Retry")}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function WifiOffIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 8.82a15 15 0 0 1 20 0" />
      <path d="M5 12.86a10 10 0 0 1 14 0" />
      <path d="M8.5 16.43a5 5 0 0 1 7 0" />
      <path d="M12 20h.01" />
      <path d="m2 2 20 20" />
    </svg>
  );
}
