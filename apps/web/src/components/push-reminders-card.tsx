import { useState } from "react";
import { useI18n } from "../lib/i18n";
import {
  enableReminders,
  pushConfigured,
  pushPermission,
  pushSupported,
  type PushPermission,
} from "../lib/push";
import { BellIcon, CheckIcon } from "./icons";
import { Button, Card, useToast } from "./ui";

/* Per-booking opt-in shown on the manage link. The header bell covers all
 * saved bookings; this card is the visible entry point right where the
 * customer just booked. */
export function PushRemindersCard({ token }: { token: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const [permission, setPermission] = useState<PushPermission>(() =>
    pushPermission(),
  );
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!pushConfigured() || !pushSupported() || permission === "denied") {
    return null;
  }

  async function turnOn() {
    setBusy(true);
    try {
      const result = await enableReminders([token]);
      setPermission(pushPermission());
      if (result.enabled > 0) {
        setEnabled(true);
        toast.push({
          tone: "success",
          title: t("Reminders are on"),
          description: t(
            "We will remind you the day before at the same time and 1 hour before.",
          ),
        });
      } else {
        toast.push({
          tone: "info",
          title: t("This booking cannot get reminders"),
          description: t("Reminders are only sent for upcoming appointments."),
        });
      }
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

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          {enabled ? <CheckIcon size={16} /> : <BellIcon size={16} />}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-900">
            {enabled ? t("Reminders are on") : t("Appointment reminders")}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-500">
            {enabled
              ? t(
                  "This device will get a reminder the day before and 1 hour before your appointment.",
                )
              : t(
                  "Get a notification the day before at the same time, and 1 hour before. The salon name and time are included.",
                )}
          </p>
          {enabled ? null : (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              loading={busy}
              onClick={() => void turnOn()}
            >
              {t("Turn on reminders")}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
