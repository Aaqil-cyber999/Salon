import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  disableReminders,
  enableReminders,
  hasPushSubscription,
  pushConfigured,
  pushPermission,
  pushSupported,
  storedBookingTokens,
  type PushPermission,
} from "../lib/push";
import { useI18n } from "../lib/i18n";
import { BellIcon } from "./icons";
import { Button, useToast } from "./ui";

export function NotificationBell() {
  const { t } = useI18n();
  const toast = useToast();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<PushPermission>(() =>
    pushPermission(),
  );
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  const supported = pushSupported();
  const configured = pushConfigured();
  const tokens = useMemo(() => storedBookingTokens(), [open]);

  useEffect(() => {
    if (!open) return;
    setPermission(pushPermission());
    let active = true;
    void hasPushSubscription().then((value) => {
      if (active) setSubscribed(value);
    });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function turnOn() {
    const list = tokens.length > 0 ? tokens : storedBookingTokens();
    if (list.length === 0) {
      toast.push({
        tone: "info",
        title: t("No saved bookings on this device"),
        description: t(
          "Open your booking link, or find your booking by phone number, then turn reminders on.",
        ),
      });
      return;
    }
    setBusy(true);
    try {
      const result = await enableReminders(list);
      setSubscribed(true);
      setPermission(pushPermission());
      toast.push({
        tone: "success",
        title: t("Reminders are on"),
        description:
          result.enabled > 0
            ? t(
                "We will remind you the day before and 1 hour before your appointment.",
              )
            : t(
                "Open a current booking link to enable reminders for that appointment.",
              ),
      });
    } catch (error) {
      toast.push({
        tone: "error",
        title: t("Could not turn on reminders"),
        description:
          error instanceof Error ? error.message : t("Please try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      await disableReminders(storedBookingTokens());
      setSubscribed(false);
      toast.push({
        tone: "success",
        title: t("Reminders turned off"),
        description: t("This device will not receive appointment notifications."),
      });
    } catch (error) {
      toast.push({
        tone: "error",
        title: t("Could not turn off reminders"),
        description:
          error instanceof Error ? error.message : t("Please try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={wrapRef}>
      <button
        type="button"
        aria-label={t("Notifications")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-600 transition hover:bg-ink-50 hover:text-ink-950 active:scale-95"
      >
        <BellIcon size={18} />
        {subscribed ? (
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand-600 ring-2 ring-paper" />
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-10 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-ink-100 bg-paper p-4 text-sm shadow-xl">
          <p className="font-semibold text-ink-950">{t("Notifications")}</p>

          {!configured ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              {t("Appointment reminders are not switched on for this website yet.")}
            </p>
          ) : !supported ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              {t(
                "This browser cannot show notifications. On iPhone, add this website to your Home Screen first, then open it from there.",
              )}
            </p>
          ) : permission === "denied" ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              {t(
                "Notifications are blocked for this site. Allow them in your browser settings, then try again.",
              )}
            </p>
          ) : subscribed ? (
            <>
              <p className="mt-2 text-xs leading-relaxed text-ink-500">
                {t(
                  "Reminders are on for the bookings saved on this device: the day before at the same time, and 1 hour before.",
                )}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                loading={busy}
                onClick={() => void turnOff()}
              >
                {t("Turn off reminders")}
              </Button>
            </>
          ) : (
            <>
              <p className="mt-2 text-xs leading-relaxed text-ink-500">
                {tokens.length > 0
                  ? t(
                      "Get a reminder the day before and 1 hour before your appointment. The salon name and time are included.",
                    )
                  : t(
                      "Open your booking link (or find it by phone number) so we know which appointment to remind you about.",
                    )}
              </p>
              {tokens.length > 0 ? (
                <Button
                  variant="accent"
                  size="sm"
                  className="mt-3 w-full"
                  loading={busy}
                  onClick={() => void turnOn()}
                >
                  {t("Turn on reminders")}
                </Button>
              ) : (
                <Link
                  to="/find-booking"
                  onClick={() => setOpen(false)}
                  className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-xl bg-ink-950 px-3 text-xs font-medium text-paper transition hover:bg-ink-800 active:scale-[0.98]"
                >
                  {t("Find my booking")}
                </Link>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
