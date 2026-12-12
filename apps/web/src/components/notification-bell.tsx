import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  disableReminders,
  enableReminders,
  fetchNotifications,
  hasPushSubscription,
  lastSeenNotificationAt,
  markNotificationsSeen,
  pushConfigured,
  pushPermission,
  pushSupported,
  storedBookingTokens,
  type InboxNotification,
  type PushPermission,
} from "../lib/push";
import { useI18n } from "../lib/i18n";
import { BellIcon } from "./icons";
import { Button, Spinner, useToast } from "./ui";

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function NotificationBell() {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<PushPermission>(() =>
    pushPermission(),
  );
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inbox, setInbox] = useState<InboxNotification[]>([]);
  const [inboxLoading, setInboxLoading] = useState(true);
  const [seenAt, setSeenAt] = useState<string | null>(() =>
    lastSeenNotificationAt(),
  );

  const supported = pushSupported();
  const configured = pushConfigured();
  const tokens = useMemo(() => storedBookingTokens(), [open]);
  const latest = inbox[0]?.createdAt ?? null;
  const hasUnread = Boolean(latest && (!seenAt || latest > seenAt));

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      setInbox(await fetchNotifications(20));
    } finally {
      setInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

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
    void loadInbox();
    markNotificationsSeen(latest);
    setSeenAt(latest);
  }, [open, latest, loadInbox]);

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

  function openNotification(item: InboxNotification) {
    setOpen(false);
    const target = item.url || "/";
    if (/^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(target);
  }

  async function turnOn() {
    const list = tokens.length > 0 ? tokens : storedBookingTokens();
    if (list.length === 0) {
      toast.push({
        tone: "info",
        title: t("No saved bookings on this device"),
        description: t(
          "Open your booking link or find your booking by phone number, then turn reminders on.",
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
        {hasUnread ? (
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand-600 ring-2 ring-paper" />
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-10 z-40 max-h-[calc(100vh-6rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-ink-100 bg-paper p-4 text-sm shadow-xl">
          <p className="font-semibold text-ink-950">{t("Notifications")}</p>

          <div className="mt-3 space-y-2">
            {inboxLoading ? (
              <div className="flex items-center gap-2 py-3 text-xs text-ink-500">
                <Spinner className="h-4 w-4" /> {t("Loading notifications…")}
              </div>
            ) : inbox.length === 0 ? (
              <p className="rounded-xl bg-ink-50 px-3 py-2.5 text-xs leading-relaxed text-ink-500">
                {t("No notifications yet. Shop news and reminders will appear here.")}
              </p>
            ) : (
              inbox.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNotification(item)}
                  className="block w-full rounded-xl border border-ink-100 bg-paper px-3 py-2.5 text-left transition hover:border-ink-200 hover:bg-ink-50"
                >
                  <span className="block text-xs font-semibold text-ink-950">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-600">
                    {item.body}
                  </span>
                  <span className="mt-1 block text-[10px] uppercase tracking-wide text-ink-400">
                    {formatWhen(item.createdAt)}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="my-3 border-t border-ink-100" />

          <p className="text-xs font-semibold text-ink-900">
            {t("Appointment reminders")}
          </p>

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
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
