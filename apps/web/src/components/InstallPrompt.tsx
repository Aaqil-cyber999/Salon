import { useEffect, useState } from "react";
import { useI18n } from "../lib/i18n";
import { ShareIcon, XIcon } from "./icons";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "barberbook:install-dismissed";
const IOS_DISMISS_KEY = "barberbook:ios-hint-dismissed";

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      if (localStorage.getItem(DISMISS_KEY)) return;
      setInstallEvent(event as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const ua = navigator.userAgent;
    const isIosSafari = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua);
    if (isIosSafari && !localStorage.getItem(IOS_DISMISS_KEY)) setIosHint(true);

    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installEvent && !iosHint) return null;

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, "1");
    localStorage.setItem(IOS_DISMISS_KEY, "1");
    setInstallEvent(null);
    setIosHint(false);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "dismissed") localStorage.setItem(DISMISS_KEY, "1");
    setInstallEvent(null);
  }

  return (
    <div className="safe-float-x fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md">
      <div className="theme-dark flex items-start gap-3 rounded-2xl bg-ink-950 p-3.5 text-paper shadow-xl shadow-ink-950/25">
        <img
          src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
          alt=""
          className="mt-0.5 h-10 w-10 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t("Install bookbarber.lk")}</p>
          {installEvent ? (
            <>
              <p className="mt-0.5 text-xs leading-relaxed text-paper/70">
                {t("One tap from your home screen. Book faster next time.")}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void install()}
                  className="h-8 rounded-lg bg-paper px-3 text-xs font-semibold text-ink-950 transition hover:bg-ink-50"
                >
                  {t("Install")}
                </button>
                <button
                  type="button"
                  onClick={dismiss}
                  className="h-8 rounded-lg px-3 text-xs font-medium text-paper/70 transition hover:text-paper"
                >
                  {t("Not now")}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs leading-relaxed text-paper/70">
                {t("Tap")}
                <ShareIcon size={12} className="text-paper" />
                {t("Share, then")}
                <span className="font-semibold text-paper">
                  {t("Add to Home Screen")}
                </span>
                .
              </p>
              <button
                type="button"
                onClick={dismiss}
                className="mt-2 h-8 rounded-lg px-3 text-xs font-medium text-paper/70 transition hover:text-paper"
              >
                {t("Got it")}
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("Dismiss install prompt")}
          className="-my-1 -mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-paper/50 transition hover:bg-paper/10 hover:text-paper"
        >
          <XIcon size={16} />
        </button>
      </div>
    </div>
  );
}
