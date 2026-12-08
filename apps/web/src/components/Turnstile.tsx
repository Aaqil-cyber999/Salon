import { useEffect, useRef, useState } from "react";
import { staticSupabaseMode } from "../lib/public-api";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the security check."));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Renders the Cloudflare widget only when a site key is configured. Local
 * development without a key relies on the API's development bypass.
 */
export function Turnstile({
  onToken,
  resetKey = 0,
}: {
  onToken: (token: string | undefined) => void;
  resetKey?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY || staticSupabaseMode) return;
    let widgetId: string | null = null;
    let cancelled = false;

    loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId = window.turnstile.render(container.current, {
          sitekey: SITE_KEY,
          theme: "light",
          size: "flexible",
          callback: (token) => onToken(token),
          "expired-callback": () => onToken(undefined),
          "error-callback": () => {
            setFailed(true);
            onToken(undefined);
          },
        });
      })
      .catch(() => setFailed(true));

    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) {
        try {
          window.turnstile.remove(widgetId);
        } catch {
          // The widget may already be gone during a fast unmount.
        }
      }
    };
  }, [onToken, resetKey]);

  // Static GitHub Pages builds cannot verify the challenge server-side.
  if (!SITE_KEY || staticSupabaseMode) return null;
  if (failed) {
    return (
      <p className="text-xs text-danger-500">
        The security check could not load. Refresh the page and try again.
      </p>
    );
  }
  return <div ref={container} className="min-h-[65px]" />;
}

export const turnstileEnabled = Boolean(SITE_KEY);
