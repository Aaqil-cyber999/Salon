import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import { publicApi } from "../../lib/public-api";
import { saveManageToken } from "../../lib/manage-tokens";
import {
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  upcomingDates,
} from "../../lib/format";
import { Logo } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { LanguageSwitcher } from "../../components/language-switcher";
import { PushRemindersCard } from "../../components/push-reminders-card";
import { useI18n } from "../../lib/i18n";
import {
  Button,
  Card,
  ErrorState,
  Select,
  Skeleton,
  buttonClasses,
  useToast,
} from "../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  ShareIcon,
} from "../../components/icons";
import { BookingSummaryCard } from "./booking/BookingSummaryCard";
import { PublicShell } from "./booking/PublicShell";
import { RescheduleSheet } from "./booking/RescheduleSheet";
import { downloadIcs } from "./booking/download-ics";

export default function BookingPage() {
  const { t } = useI18n();
  const { token = "" } = useParams();
  const location = useLocation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<"reschedule" | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const [reminderLead, setReminderLead] = useState(30);
  const dates = useMemo(() => upcomingDates(14), []);

  const bookingQuery = useQuery({
    queryKey: ["public-booking", token],
    queryFn: () => publicApi.getBooking(token),
    enabled: Boolean(token),
  });

  const booking = bookingQuery.data?.booking;
  const timeZone = booking?.shop.timezone ?? "Asia/Colombo";
  const fresh = Boolean((location.state as { fresh?: boolean } | null)?.fresh);

  /* A booking opened from its manage link counts as "mine" on this device,
   * so the live queue can focus on that barber. */
  useEffect(() => {
    if (booking && token) saveManageToken(booking.shop.slug, token);
  }, [booking, token]);

  /* In-app reminder for the last day before a confirmed appointment. It is
   * computed on load; the calendar file carries the recurring reminder. */
  const reminder = useMemo(() => {
    if (!booking || booking.status !== "confirmed") return null;
    const remaining = new Date(booking.startsAt).getTime() - Date.now();
    if (remaining <= 0 || remaining > 24 * 60 * 60 * 1000) return null;
    const hours = remaining / 3_600_000;
    if (hours < 1) return { key: "starting in less than an hour" };
    if (hours < 2) return { key: "starting in about an hour" };
    return {
      key: "starting in about {hours} hours",
      vars: { hours: Math.round(hours) },
    };
  }, [booking]);

  const months = useMemo(
    () => [...new Set(dates.map((entry) => entry.slice(0, 7)))],
    [dates],
  );

  const daysQuery = useQuery({
    queryKey: [
      "reschedule-days",
      token,
      booking?.serviceId,
      booking?.staffId,
      months.join(","),
    ],
    queryFn: async () => {
      const responses = await Promise.all(
        months.map((month) =>
          publicApi.getAvailabilityDays(
            booking?.shop.slug ?? "",
            booking?.serviceId ?? "",
            month,
            booking?.staffId,
          ),
        ),
      );
      return new Set(responses.flatMap((response) => response.dates));
    },
    enabled: panel === "reschedule" && Boolean(booking?.serviceId),
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!daysQuery.data) return;
    const first = dates.find((entry) => daysQuery.data?.has(entry));
    if (!date || !daysQuery.data.has(date)) {
      setDate(first ?? dates[0] ?? "");
      setSlot(null);
    }
  }, [daysQuery.data, date, dates]);

  const slotsQuery = useQuery({
    queryKey: [
      "reschedule-slots",
      token,
      booking?.serviceId,
      booking?.staffId,
      date,
    ],
    queryFn: () =>
      publicApi.getAvailability(
        booking?.shop.slug ?? "",
        booking?.serviceId ?? "",
        date,
        booking?.staffId,
      ),
    enabled: panel === "reschedule" && Boolean(booking?.serviceId && date),
    placeholderData: (previous) => previous,
  });

  const reschedule = useMutation({
    mutationFn: () => {
      if (!slot) throw new Error(t("Pick a new time first."));
      return publicApi.rescheduleBooking(token, slot);
    },
    onSuccess: (response) => {
      queryClient.setQueryData(["public-booking", token], response);
      setPanel(null);
      setSlot(null);
      toast.push({
        tone: "success",
        title: t("New time confirmed."),
        description: t("Your booking reference has not changed."),
      });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: t("Could not change the time"),
        description:
          error instanceof ApiError
            ? error.message
            : t("Please try another slot."),
      });
      if (error instanceof ApiError && error.code === "slot_unavailable") {
        setSlot(null);
        void queryClient.invalidateQueries({ queryKey: ["reschedule-slots"] });
      }
    },
  });

  if (bookingQuery.isLoading) {
    return (
      <PublicShell>
        <div className="space-y-4" aria-hidden="true">
          <Skeleton className="h-44 w-full rounded-3xl" />
          <div className="grid grid-cols-2 gap-2">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </PublicShell>
    );
  }

  if (bookingQuery.isError || !booking) {
    return (
      <PublicShell>
        <ErrorState
          message={
            bookingQuery.error instanceof ApiError
              ? bookingQuery.error.message
              : t("We could not load this booking.")
          }
          onRetry={() => void bookingQuery.refetch()}
        />
        <p className="mt-4 text-center text-sm text-ink-500">
          {t(
            "Booking links expire 30 days after the appointment. If you need help,",
          )}{" "}
          <Link
            to="/find-booking"
            className="font-semibold text-ink-900 underline underline-offset-4"
          >
            {t("find your booking by phone number")}
          </Link>
          .
        </p>
      </PublicShell>
    );
  }

  const { shop } = booking;
  const rebookParams = new URLSearchParams();
  if (booking.serviceId) rebookParams.set("service", booking.serviceId);
  if (booking.staffId) rebookParams.set("staff", booking.staffId);
  const rebookHref = `/shop/${shop.slug}?${rebookParams.toString()}`;
  const shareMessage = `My bookbarber.lk appointment at ${shop.name}: ${booking.reference} on ${formatLongDate(booking.startsAt)} at ${formatTime(booking.startsAt)}. ${window.location.href}`;

  return (
    <div style={accentVars(shop.accentColor)} className="min-h-screen pb-16">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-1 px-4 py-3">
          <BackLink />
          <Logo to="/" responsive />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <LanguageSwitcher compact />
            <Link
              to={`/shop/${shop.slug}`}
              className="whitespace-nowrap text-sm font-medium text-ink-600 hover:text-ink-950"
            >
              {t("Visit shop")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {fresh ? (
          <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
            <CheckIcon size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">
                {booking.status === "pending"
                  ? t("Request sent")
                  : t("You are booked")}
              </p>
              <p className="mt-0.5 text-brand-700">
                {t(
                  "Save this page — it is your booking link. The shop also has your phone number.",
                )}
              </p>
            </div>
          </div>
        ) : null}

        {reminder ? (
          <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
            <ClockIcon size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">
                {t("Your appointment is {when}", {
                  when: t(reminder.key, reminder.vars),
                })}
              </p>
              <p className="mt-0.5 text-brand-700">
                {t("{service} with {barber} at {time}, {date}.", {
                  service: booking.serviceName,
                  barber: booking.staffName ?? t("the shop"),
                  time: formatTime(booking.startsAt, timeZone),
                  date: formatLongDate(booking.startsAt, timeZone),
                })}{" "}
                {t("Add it to your calendar so the reminder reaches you.")}
              </p>
            </div>
          </div>
        ) : null}

        <BookingSummaryCard booking={booking} timeZone={timeZone} />

        {booking.status === "pending" ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
            <p className="font-semibold">
              {t("Waiting for the shop to confirm")}
            </p>
            <p className="mt-0.5 text-amber-700 dark:text-amber-200/80">
              {t(
                "This shop reviews requests. You will get a call or message if the time changes.",
              )}
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            onClick={() => downloadIcs(booking, reminderLead)}
          >
            <CalendarIcon size={16} /> {t("Add to calendar")}
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-paper px-4 text-sm font-medium text-ink-900 ring-1 ring-inset ring-ink-200 hover:bg-ink-50"
          >
            <ShareIcon size={16} /> {t("Share")}
          </a>
        </div>

        {(booking.status === "pending" || booking.status === "confirmed") &&
        new Date(booking.startsAt).getTime() > Date.now() ? (
          <PushRemindersCard token={token} />
        ) : null}

        <label className="flex items-center justify-center gap-2 text-xs text-ink-500">
          <span>{t("Calendar reminder")}</span>
          <Select
            value={reminderLead}
            onChange={(event) => setReminderLead(Number(event.target.value))}
            className="h-9 w-auto text-xs"
            aria-label={t("Calendar reminder time")}
          >
            <option value={0}>{t("No reminder")}</option>
            <option value={15}>{t("15 minutes before")}</option>
            <option value={30}>{t("30 minutes before")}</option>
            <option value={60}>{t("1 hour before")}</option>
            <option value={120}>{t("2 hours before")}</option>
          </Select>
        </label>

        {booking.serviceId ? (
          <Card className="p-4">
            <p className="text-sm font-semibold text-ink-900">
              {t("Book this again")}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-500">
              {t(
                "Opens a new booking at {shop} with {service} prefilled. You can change the service, barber, day or time before confirming.",
                { shop: shop.name, service: booking.serviceName },
              )}
            </p>
            <Link
              to={rebookHref}
              className={buttonClasses({
                variant: "secondary",
                size: "sm",
                className: "mt-3",
              })}
            >
              {t("Book again")}
            </Link>
          </Card>
        ) : null}

        {booking.canReschedule ? (
          <Card className="p-4">
            <p className="text-sm font-semibold text-ink-900">
              {t("Need a different time?")}
            </p>
            <p className="mt-0.5 text-xs text-ink-500">
              {t("Rescheduling closes {cutoff} before the appointment.", {
                cutoff: formatDuration(shop.rescheduleCutoffMinutes),
              })}
            </p>
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSlot(null);
                  setPanel("reschedule");
                }}
              >
                {t("Reschedule")}
              </Button>
            </div>
          </Card>
        ) : booking.status === "pending" || booking.status === "confirmed" ? (
          <p className="px-1 text-center text-xs text-ink-500">
            {t(
              "Need to change something? Call the shop and they will sort it out.",
            )}
          </p>
        ) : null}

        <p className="px-2 pb-4 text-center text-xs leading-relaxed text-ink-400">
          {t(
            "Save this page. This link is the only way to manage the booking online and expires 30 days after your appointment.",
          )}
        </p>
      </main>

      <RescheduleSheet
        open={panel === "reschedule"}
        booking={booking}
        timeZone={timeZone}
        dates={dates}
        date={date}
        available={daysQuery.data}
        daysLoading={daysQuery.isLoading}
        daysFetching={daysQuery.isFetching}
        slots={slotsQuery.data?.slots ?? []}
        slotsLoading={slotsQuery.isLoading}
        slot={slot}
        onSelectDate={(next) => {
          setDate(next);
          setSlot(null);
        }}
        onSelectSlot={setSlot}
        onClose={() => setPanel(null)}
        onConfirm={() => reschedule.mutate()}
        loading={reschedule.isPending}
      />
    </div>
  );
}
