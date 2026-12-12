import { useCallback, useEffect, useState } from "react";
import { useI18n } from "../lib/i18n";
import {
  enableReminders,
  pushConfigured,
  pushPermission,
  pushSupported,
  updateReminderTime,
  type PushPermission,
} from "../lib/push";
import { BellIcon } from "./icons";
import { Card, Select, useToast } from "./ui";

const REMINDER_OPTIONS = [
  { value: 15, label: "15 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 120, label: "2 hours before" },
  { value: 180, label: "3 hours before" },
];

/* Per-booking reminder settings shown on the manage link. Reminders are
 * always on — the customer just picks when they want the notification. */
export function PushRemindersCard({ token }: { token: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [permission, setPermission] = useState<PushPermission>(() =>
    pushPermission(),
  );
  const [minutes, setMinutes] = useState(60);
  const [autoEnabled, setAutoEnabled] = useState(false);

  const canShow = pushConfigured() && pushSupported() && permission !== "denied";

  const autoSubscribe = useCallback(async () => {
    if (!canShow || autoEnabled) return;
    try {
      const result = await enableReminders([token], minutes);
      setPermission(pushPermission());
      if (result.enabled > 0) {
        setAutoEnabled(true);
      }
    } catch {
      /* Permission denied or not configured — the card hides itself. */
      setPermission(pushPermission());
    }
  }, [canShow, autoEnabled, token, minutes]);

  useEffect(() => {
    void autoSubscribe();
  }, [autoSubscribe]);

  if (!canShow) return null;

  async function handleChange(value: number) {
    setMinutes(value);
    try {
      if (!autoEnabled) {
        const result = await enableReminders([token], value);
        setPermission(pushPermission());
        if (result.enabled > 0) setAutoEnabled(true);
      } else {
        await updateReminderTime([token], value);
      }
      toast.push({
        tone: "success",
        title: t("Reminder updated"),
        description: t(
          "We will notify you {time} before your appointment.",
          { time: t(REMINDER_OPTIONS.find((o) => o.value === value)?.label ?? "") },
        ),
      });
    } catch (error) {
      toast.push({
        tone: "error",
        title: t("Could not update reminder"),
        description:
          error instanceof Error ? error.message : t("Please try again."),
      });
    }
  }

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <BellIcon size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink-900">
            {t("Appointment reminders")}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-500">
            {autoEnabled
              ? t("You will get a push notification before your appointment.")
              : t("Get a push notification before your appointment.")}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <label className="text-xs text-ink-600">{t("Remind me")}</label>
            <Select
              value={minutes}
              onChange={(event) => void handleChange(Number(event.target.value))}
              className="h-9 text-xs"
            >
              {REMINDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
    </Card>
  );
}
