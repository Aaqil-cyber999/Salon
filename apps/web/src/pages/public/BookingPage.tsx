import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AvailabilitySlot } from "@barberbook/shared";
import { api, ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import {
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  mapsLink,
  upcomingDates,
  whatsappLink,
} from "../../lib/format";
import type {
  AvailabilityDaysResponse,
  AvailabilityResponse,
  BookingResponse,
} from "../../types";
import { Logo, ShopMark } from "../../components/brand";
import { DateStrip, TimeSlotGrid } from "../../components/booking-controls";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Sheet,
  Skeleton,
  StatusBadge,
  Textarea,
  useToast,
} from "../../components/ui";
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  ShareIcon,
  WhatsAppIcon,
  XIcon,
} from "../../components/icons";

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
    queryKey: ["reschedule-days", token, booking?.serviceId, booking?.staffId, months.join(",")],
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
    queryKey: ["reschedule-slots", token, booking?.serviceId, booking?.staffId, date],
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
        description: error instanceof ApiError ? error.message : "Please call the shop.",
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
        description: error instanceof ApiError ? error.message : "Please try another slot.",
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
          <Link to="/find-booking" className="font-semibold text-ink-900 underline underline-offset-4">
            find your booking by reference
          </Link>
          .
        </p>
      </PublicShell>
    );
  }

  const { shop } = booking;
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");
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

        <Card className="overflow-hidden">
          <div className="accent-bg px-5 py-6 sm:px-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest opacity-75">
                  Booking reference
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                  {booking.reference}
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </div>
            <div className="mt-4 flex items-center gap-4 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon size={15} />
                {formatLongDate(booking.startsAt, timeZone)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon size={15} />
                {formatTime(booking.startsAt, timeZone)}
              </span>
            </div>
          </div>

          <div className="divide-y divide-ink-100">
            <div className="flex items-start gap-3 px-5 py-4">
              <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={44} />
              <div className="min-w-0 flex-1">
                <Link
                  to={`/shop/${shop.slug}`}
                  className="font-semibold text-ink-950 underline-offset-4 hover:underline"
                >
                  {shop.name}
                </Link>
                {address ? (
                  <a
                    href={mapsLink(address)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 flex items-start gap-1.5 text-sm text-ink-500 hover:text-ink-800"
                  >
                    <MapPinIcon size={14} className="mt-0.5 shrink-0" />
                    {address}
                  </a>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {shop.phone ? (
                    <a
                      href={`tel:${shop.phone.replace(/\s/g, "")}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 text-xs font-medium text-ink-800"
                    >
                      <PhoneIcon size={13} /> Call shop
                    </a>
                  ) : null}
                  {shop.whatsappNumber ? (
                    <a
                      href={whatsappLink(
                        shop.whatsappNumber,
                        `Hi ${shop.name}, about booking ${booking.reference}.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 text-xs font-medium text-brand-700"
                    >
                      <WhatsAppIcon size={13} /> WhatsApp
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 px-5 py-4 text-sm">
              <Row label="Service" value={booking.serviceName} />
              <Row label="Barber" value={booking.staffName ?? "Any barber"} />
              <Row label="Duration" value={formatDuration(booking.durationMinutes)} />
              <Row label="Name" value={booking.customerName} />
              <Row label="Phone" value={booking.customerPhone} />
              {booking.customerNote ? (
                <Row label="Your note" value={booking.customerNote} />
              ) : null}
            </div>

            <div className="space-y-2 px-5 py-4 text-sm">
              <Row
                label="Service price"
                value={formatMoney(booking.servicePriceCents, shop.currency)}
              />
              <Row
                label="Appointment fee"
                value={
                  booking.appointmentFeeCents === 0
                    ? "Free"
                    : formatMoney(booking.appointmentFeeCents, shop.currency)
                }
              />
              <div className="flex items-center justify-between border-t border-ink-100 pt-2.5 text-base font-semibold text-ink-950">
                <span>Pay at the shop</span>
                <span className="tabular-nums">
                  {formatMoney(booking.totalCents, shop.currency)}
                </span>
              </div>
              {shop.feePolicyText ? (
                <p className="pt-1 text-xs leading-relaxed text-ink-500">{shop.feePolicyText}</p>
              ) : null}
            </div>

            {booking.status === "cancelled" || booking.status === "rejected" ? (
              <div className="flex items-start gap-2 px-5 py-4 text-sm text-danger-600">
                <AlertIcon size={16} className="mt-0.5" />
                <p>
                  This booking is {booking.status}
                  {booking.cancelReason ? `: ${booking.cancelReason}` : "."} You are
                  welcome to book a new time.
                </p>
              </div>
            ) : null}
          </div>
        </Card>

        {booking.status === "pending" ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-semibold">Waiting for the shop to confirm</p>
            <p className="mt-0.5 text-amber-700">
              This shop reviews requests. You will get a call or message if the time
              changes.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => downloadIcs(booking)}>
            <CalendarIcon size={16} /> Add to calendar
          </Button>
          <a
            href={whatsappLink(booking.customerPhone, shareMessage)}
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
            Online changes are closed for this booking. Call the shop if you need help.
          </p>
        ) : null}

        <p className="px-2 pb-4 text-center text-xs leading-relaxed text-ink-400">
          Save this page. This link is the only way to manage the booking online
          and expires 30 days after your appointment.
        </p>
      </main>

      <Sheet
        open={panel === "cancel"}
        onClose={() => setPanel(null)}
        title="Cancel this booking?"
        description={`${booking.serviceName} · ${formatLongDate(booking.startsAt, timeZone)} at ${formatTime(booking.startsAt, timeZone)}`}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setPanel(null)}>
              Keep booking
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              loading={cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              Yes, cancel
            </Button>
          </div>
        }
      >
        <Field label="Reason" hint="Optional">
          <Textarea
            rows={3}
            placeholder="Let the shop know why (optional)"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </Field>
        <p className="mt-3 text-xs text-ink-500">
          This cannot be undone. You can always book a new time afterwards.
        </p>
      </Sheet>

      <Sheet
        open={panel === "reschedule"}
        onClose={() => setPanel(null)}
        title="Pick a new time"
        description={`Currently ${formatLongDate(booking.startsAt, timeZone)} at ${formatTime(booking.startsAt, timeZone)}`}
        size="lg"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setPanel(null)}>
              Back
            </Button>
            <Button
              variant="accent"
              className="flex-1"
              disabled={!slot}
              loading={reschedule.isPending}
              onClick={() => reschedule.mutate()}
            >
              Confirm new time
            </Button>
          </div>
        }
      >
        {daysQuery.isLoading ? (
          <div className="flex gap-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-[72px] w-[68px] shrink-0" />
            ))}
          </div>
        ) : (
          <DateStrip
            dates={dates}
            selected={date}
            onSelect={(next) => {
              setDate(next);
              setSlot(null);
            }}
            available={daysQuery.data}
            loading={daysQuery.isFetching}
          />
        )}

        <div className="mt-4">
          {slotsQuery.isLoading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-11" />
              ))}
            </div>
          ) : slotsQuery.data?.slots.length ? (
            <TimeSlotGrid
              slots={slotsQuery.data.slots as AvailabilitySlot[]}
              selected={slot}
              onSelect={setSlot}
              timeZone={timeZone}
            />
          ) : (
            <p className="rounded-xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">
              No open times on this day. Try another date above.
            </p>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-ink-500">{label}</span>
      <span className="max-w-[65%] text-right font-medium text-ink-900">{value}</span>
    </div>
  );
}

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <Link to="/find-booking" className="text-sm font-medium text-ink-600">
            Find a booking
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-10">{children}</main>
    </div>
  );
}

function downloadIcs(booking: BookingResponse["booking"]) {
  const start = new Date(booking.startsAt);
  const end = new Date(booking.endsAt);
  const stamp = (date: Date) =>
    date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const location = [booking.shop.addressLine, booking.shop.city].filter(Boolean).join(", ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//BarberBook//Booking//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@barberbook.lk`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(`${booking.serviceName} at ${booking.shop.name}`)}`,
    `LOCATION:${escapeIcs(location)}`,
    `DESCRIPTION:${escapeIcs(`Booking ${booking.reference} with ${booking.staffName ?? "the shop"}. Pay at the shop.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `barberbook-${booking.reference}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeIcs(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
