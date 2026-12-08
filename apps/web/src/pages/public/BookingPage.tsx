import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import {
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  upcomingDates,
} from "../../lib/format";
import type {
  AvailabilityDaysResponse,
  AvailabilityResponse,
  BookingResponse,
} from "../../types";
import { Logo } from "../../components/brand";
import {
  Button,
  Card,
  ErrorState,
  Skeleton,
  useToast,
} from "../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ShareIcon,
  XIcon,
} from "../../components/icons";
import { BookingSummaryCard } from "./booking/BookingSummaryCard";
import { CancelSheet } from "./booking/CancelSheet";
import { PublicShell } from "./booking/PublicShell";
import { RescheduleSheet } from "./booking/RescheduleSheet";
import { downloadIcs } from "./booking/download-ics";

export default function BookingPage() {
  const { token = "" } = useParams();
  const location = useLocation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<"cancel" | "reschedule" | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const dates = useMemo(() => upcomingDates(14), []);

  const bookingQuery = useQuery({
    queryKey: ["public-booking", token],
    queryFn: () => api.get<BookingResponse>(`/public/bookings/${token}`),
    enabled: Boolean(token),
  });

  const booking = bookingQuery.data?.booking;
  const timeZone = booking?.shop.timezone ?? "Asia/Colombo";
  const fresh = Boolean((location.state as { fresh?: boolean } | null)?.fresh);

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
        months.map((month) => {
          const params = new URLSearchParams({
            serviceId: booking?.serviceId ?? "",
            month,
          });
          if (booking?.staffId) params.set("staffId", booking.staffId);
          return api.get<AvailabilityDaysResponse>(
            `/public/shops/${booking?.shop.slug}/availability/days?${params.toString()}`,
          );
        }),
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
    queryFn: () => {
      const params = new URLSearchParams({
        serviceId: booking?.serviceId ?? "",
        date,
      });
      if (booking?.staffId) params.set("staffId", booking.staffId);
      return api.get<AvailabilityResponse>(
        `/public/shops/${booking?.shop.slug}/availability?${params.toString()}`,
      );
    },
    enabled: panel === "reschedule" && Boolean(booking?.serviceId && date),
    placeholderData: (previous) => previous,
  });

  const cancel = useMutation({
    mutationFn: () =>
      api.post<BookingResponse>(`/public/bookings/${token}/cancel`, {
        reason: cancelReason || undefined,
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(["public-booking", token], response);
      setPanel(null);
      setCancelReason("");
      toast.push({ tone: "success", title: "Booking cancelled." });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: "Could not cancel online",
        description:
          error instanceof ApiError ? error.message : "Please call the shop.",
      });
    },
  });

  const reschedule = useMutation({
    mutationFn: () =>
      api.post<BookingResponse>(`/public/bookings/${token}/reschedule`, {
        startsAt: slot,
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(["public-booking", token], response);
      setPanel(null);
      setSlot(null);
      toast.push({
        tone: "success",
        title: "New time confirmed.",
        description: "Your booking reference has not changed.",
      });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: "Could not change the time",
        description:
          error instanceof ApiError ? error.message : "Please try another slot.",
      });
      if (error instanceof ApiError && error.code === "slot_unavailable") {
        setSlot(null);
        void queryClient.invalidateQueries({ queryKey: ["reschedule-slots"] });
      }
    },
  });

  if (bookingQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (bookingQuery.isError || !booking) {
    return (
      <PublicShell>
        <ErrorState
          message={
            bookingQuery.error instanceof ApiError
              ? bookingQuery.error.message
              : "We could not load this booking."
          }
          onRetry={() => void bookingQuery.refetch()}
        />
        <p className="mt-4 text-center text-sm text-ink-500">
          Booking links expire 30 days after the appointment. If you need help,{" "}
          <Link
            to="/find-booking"
            className="font-semibold text-ink-900 underline underline-offset-4"
          >
            find your booking by reference
          </Link>
          .
        </p>
      </PublicShell>
    );
  }

  const { shop } = booking;
  const shareMessage = `My BarberBook appointment at ${shop.name}: ${booking.reference} on ${formatLongDate(booking.startsAt)} at ${formatTime(booking.startsAt)}. ${window.location.href}`;
  const mutable = booking.canCancel || booking.canReschedule;

  return (
    <div style={accentVars(shop.accentColor)} className="min-h-screen pb-16">
      <header className="border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <Link
            to={`/shop/${shop.slug}`}
            className="text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            Visit shop
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {fresh ? (
          <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
            <CheckIcon size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">
                {booking.status === "pending" ? "Request sent" : "You are booked"}
              </p>
              <p className="mt-0.5 text-brand-700">
                Save this page — it is your booking link. The shop also has your
                phone number.
              </p>
            </div>
          </div>
        ) : null}

        <BookingSummaryCard booking={booking} timeZone={timeZone} />

        {booking.status === "pending" ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-semibold">Waiting for the shop to confirm</p>
            <p className="mt-0.5 text-amber-700">
              This shop reviews requests. You will get a call or message if the
              time changes.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => downloadIcs(booking)}>
            <CalendarIcon size={16} /> Add to calendar
          </Button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-paper px-4 text-sm font-medium text-ink-900 ring-1 ring-inset ring-ink-200 hover:bg-ink-50"
          >
            <ShareIcon size={16} /> Share
          </a>
        </div>

        {mutable ? (
          <Card className="p-4">
            <p className="text-sm font-semibold text-ink-900">Need to change plans?</p>
            <p className="mt-0.5 text-xs text-ink-500">
              {booking.canCancel
                ? `Free cancellation up to ${formatDuration(shop.cancelCutoffMinutes)} before.`
                : "Online cancellation is closed for this booking."}{" "}
              {booking.canReschedule
                ? `Rescheduling closes ${formatDuration(shop.rescheduleCutoffMinutes)} before.`
                : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {booking.canReschedule ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSlot(null);
                    setPanel("reschedule");
                  }}
                >
                  Reschedule
                </Button>
              ) : null}
              {booking.canCancel ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger-600 hover:bg-danger-50"
                  onClick={() => setPanel("cancel")}
                >
                  <XIcon size={15} /> Cancel booking
                </Button>
              ) : null}
            </div>
          </Card>
        ) : booking.status === "pending" || booking.status === "confirmed" ? (
          <p className="px-1 text-center text-xs text-ink-500">
            Online changes are closed for this booking. Call the shop if you need
            help.
          </p>
        ) : null}

        <p className="px-2 pb-4 text-center text-xs leading-relaxed text-ink-400">
          Save this page. This link is the only way to manage the booking online
          and expires 30 days after your appointment.
        </p>
      </main>

      <CancelSheet
        open={panel === "cancel"}
        booking={booking}
        timeZone={timeZone}
        reason={cancelReason}
        onReasonChange={setCancelReason}
        onClose={() => setPanel(null)}
        onConfirm={() => cancel.mutate()}
        loading={cancel.isPending}
      />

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
