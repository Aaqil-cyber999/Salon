import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingView } from "@barberbook/shared";
import { actionLabel, dashboardActions } from "@barberbook/shared";
import {
  addDays,
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  localDateOf,
  whatsappLink,
} from "../lib/format";
import {
  useAdminBookingStatus,
  useBookingReschedule,
  useBookingStatus,
} from "../lib/booking-actions";
import { useStaff } from "../lib/dashboard";
import { publicApi } from "../lib/public-api";
import { useI18n } from "../lib/i18n";
import { cn } from "../lib/cn";
import { DateStrip, TimeSlotGrid } from "./booking-controls";
import { Button, Select, Sheet, StatusBadge } from "./ui";
import { CompleteBookingDialog } from "./complete-booking-dialog";
import {
  CalendarIcon,
  ClockIcon,
  PhoneIcon,
  ScissorsIcon,
  WhatsAppIcon,
  XIcon,
} from "./icons";

/* ------------------------------------------------------------------ */
/* Compact row used on Today and Upcoming                             */
/* ------------------------------------------------------------------ */

export function BookingCard({
  booking,
  timeZone,
  onOpen,
  onQuickAction,
  busy,
  queuePosition,
  highlight,
  showShop,
  tag,
}: {
  booking: BookingView;
  timeZone: string;
  onOpen: () => void;
  onQuickAction?: (to: BookingView["status"]) => void;
  busy?: boolean;
  queuePosition?: number;
  highlight?: boolean;
  /** Platform-admin lists span shops, so show which one this is. */
  showShop?: boolean;
  /** Small highlighted label above the service line, e.g. "For tomorrow". */
  tag?: string;
}) {
  const { t } = useI18n();
  const quick = dashboardActions(booking.status).filter(
    (status) => status !== "cancelled" && status !== "rejected",
  )[0];
  const isWalkIn = booking.source === "walk_in";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "surface flex cursor-pointer items-stretch gap-3 p-3.5 text-left transition duration-150 ease-out hover:border-ink-200 hover:shadow-lift active:scale-[0.99] motion-reduce:active:scale-100",
        highlight && "border-gold-400/70 ring-2 ring-gold-400/40",
      )}
    >
      <div className="flex w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-xl bg-ink-50 py-2 text-center">
        <span className="whitespace-nowrap text-sm font-semibold leading-tight tabular-nums text-ink-950">
          {formatTime(booking.startsAt, timeZone)}
        </span>
        <span className="mt-0.5 whitespace-nowrap text-[10px] font-medium leading-tight text-ink-400">
          {booking.durationMinutes} min
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate font-semibold text-ink-950">
            {booking.customerName}
          </p>
          <span className="shrink-0">
            <QueueToken token={booking.queueToken} isWalkIn={isWalkIn} position={queuePosition} />
          </span>
          <span className="shrink-0">
            <StatusBadge status={booking.status} />
          </span>
        </div>
        {tag ? (
          <p className="mt-1">
            <span className="inline-flex items-center rounded-md bg-gold-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-600 ring-1 ring-inset ring-gold-400/40">
              {tag}
            </span>
          </p>
        ) : null}
        <p className="mt-0.5 truncate text-sm text-ink-600">
          {booking.serviceName}
          {booking.staffName ? (
            <span className="text-ink-400"> · {booking.staffName}</span>
          ) : null}
          {showShop ? (
            <span className="text-ink-400"> · {booking.shop.name}</span>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-ink-400">
          {formatMoney(booking.totalCents, booking.shop.currency)} ·{" "}
          {t("pay at shop")}
        </p>
      </div>

      {quick && onQuickAction ? (
        <div className="flex shrink-0 items-center">
          <Button
            size="sm"
            variant={quick === "completed" ? "secondary" : "accent"}
            loading={busy}
            onClick={(event) => {
              event.stopPropagation();
              onQuickAction(quick);
            }}
          >
            {t(actionLabel(quick))}
          </Button>
        </div>
      ) : (
        <span className="flex items-center text-ink-300">
          <ScissorsIcon size={16} />
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Full detail sheet with lifecycle actions                           */
/* ------------------------------------------------------------------ */

export function BookingSheet({
  shopId,
  booking,
  timeZone,
  onClose,
  canReassign = false,
  admin = false,
}: {
  shopId: string;
  booking: BookingView | null;
  timeZone: string;
  onClose: () => void;
  /** Owners may move a booking to another barber/time. */
  canReassign?: boolean;
  /** Platform-admin view: status changes go through the admin endpoint. */
  admin?: boolean;
}) {
  const { t } = useI18n();
  const shopStatus = useBookingStatus(shopId);
  const adminStatus = useAdminBookingStatus();
  const status = admin ? adminStatus : shopStatus;
  const [completing, setCompleting] = useState(false);
  useEffect(() => {
    setCompleting(false);
  }, [booking?.id]);

  if (!booking) return null;

  const actions = dashboardActions(booking.status);
  const canChange = actions.length > 0;
  const address = [booking.shop.addressLine, booking.shop.city]
    .filter(Boolean)
    .join(", ");

  return (
    <>
    <Sheet
      open
      onClose={onClose}
      title={booking.customerName}
      description={`${booking.reference} · ${formatLongDate(booking.startsAt, timeZone)} at ${formatTime(booking.startsAt, timeZone)}`}
      footer={
        canChange ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {actions.map((to) => (
                <Button
                  key={to}
                  size="sm"
                  variant={
                    to === "cancelled" || to === "rejected" || to === "no_show"
                      ? "secondary"
                      : to === "completed"
                        ? "primary"
                        : "accent"
                  }
                  className={
                    to === "cancelled" || to === "rejected"
                      ? "text-danger-600"
                      : undefined
                  }
                  loading={status.isPending && status.variables?.to === to}
                  onClick={() =>
                    to === "completed"
                      ? setCompleting(true)
                      : status.mutate(
                          { id: booking.id, to },
                          { onSuccess: onClose },
                        )
                  }
                >
                  {t(actionLabel(to))}
                </Button>
              ))}
            </div>
            {actions.includes("cancelled") || actions.includes("rejected") ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-400 hover:text-danger-600"
                onClick={() => {
                  const reason = window.prompt(
                    t("Reason (optional). The customer may see this."),
                    "",
                  );
                  if (reason === null) return;
                  const target = actions.includes("rejected")
                    ? "rejected"
                    : "cancelled";
                  status.mutate(
                    { id: booking.id, to: target, reason },
                    { onSuccess: onClose },
                  );
                }}
              >
                <XIcon size={13} /> {t("Cancel with a reason")}
              </button>
            ) : null}
          </div>
        ) : (
          <Button variant="secondary" className="w-full" onClick={onClose}>
            {t("Close")}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl accent-soft px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              {formatLongDate(booking.startsAt, timeZone)}
            </p>
            <p className="text-lg font-semibold text-ink-950">
              {formatTime(booking.startsAt, timeZone)} –{" "}
              {formatTime(booking.endsAt, timeZone)}
            </p>
          </div>
          <StatusBadge status={booking.status} />
        </div>

        <div className="space-y-2.5 text-sm">
          <Detail icon={<ScissorsIcon size={15} />} label={booking.serviceName} />
          <Detail
            icon={<ClockIcon size={15} />}
            label={`${formatDuration(booking.durationMinutes)} · ${formatMoney(
              booking.totalCents,
              booking.shop.currency,
            )}`}
          />
          <Detail
            icon={<CalendarIcon size={15} />}
            label={booking.staffName ?? "Any barber"}
          />
          {booking.status === "completed" && booking.chargeCents != null ? (
            <Detail
              icon={<ScissorsIcon size={15} />}
              label={`${t("Collected")} ${formatMoney(booking.chargeCents, booking.shop.currency)}${
                booking.tipCents ? ` + ${t("tip")} ${formatMoney(booking.tipCents, booking.shop.currency)}` : ""
              }${booking.paymentMethod ? ` · ${t(paymentLabel(booking.paymentMethod))}` : ""}`}
            />
          ) : null}
        </div>

        <div className="rounded-xl border border-ink-100 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
            Customer
          </p>
          <p className="mt-1 font-medium text-ink-900">{booking.customerName}</p>
          <p className="text-sm text-ink-500">{booking.customerPhone}</p>
          <div className="mt-2.5 flex gap-2">
            <a
              href={`tel:${booking.customerPhone.replace(/\s/g, "")}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 text-xs font-medium text-ink-800"
            >
              <PhoneIcon size={13} /> Call
            </a>
            <a
              href={whatsappLink(
                booking.customerPhone,
                `Hi ${booking.customerName.split(" ")[0]}, about your ${booking.shop.name} booking ${booking.reference}.`,
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 text-xs font-medium text-brand-700"
            >
              <WhatsAppIcon size={13} /> WhatsApp
            </a>
          </div>
        </div>

        {booking.customerNote ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Customer note
            </p>
            <p className="mt-1 text-sm text-ink-700">{booking.customerNote}</p>
          </div>
        ) : null}

        {booking.internalNote ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Internal note
            </p>
            <p className="mt-1 text-sm text-ink-700">{booking.internalNote}</p>
          </div>
        ) : null}

        {canReassign &&
        !admin &&
        (booking.status === "pending" ||
          booking.status === "confirmed" ||
          booking.status === "arrived") ? (
          <ReassignPanel
            shopId={shopId}
            booking={booking}
            timeZone={timeZone}
          />
        ) : null}

        <div className="space-y-1.5 border-t border-ink-100 pt-3 text-xs text-ink-500">
          <p>
            Source:{" "}
            {booking.source === "walk_in"
              ? "Walk-in"
              : booking.source === "manual"
                ? "Added by shop"
                : "Online"}
          </p>
          <p>Booked: {formatLongDate(booking.createdAt, timeZone)}</p>
          {address ? <p>{address}</p> : null}
          {booking.cancelReason ? (
            <p className="text-danger-600">Reason: {booking.cancelReason}</p>
          ) : null}
        </div>

        {!canChange ? (
          <p className="rounded-xl bg-ink-50 px-3.5 py-3 text-xs text-ink-500">
            This booking is {booking.status.replace("_", " ")}. No further
            changes are possible.
          </p>
        ) : null}
      </div>
    </Sheet>
    {completing ? (
      <CompleteBookingDialog
        customerName={booking.customerName}
        serviceName={booking.serviceName}
        currency={booking.shop.currency}
        totalCents={booking.totalCents}
        pending={status.isPending && status.variables?.to === "completed"}
        onClose={() => setCompleting(false)}
        onConfirm={({ chargeCents, tipCents, paymentMethod }) =>
          status.mutate(
            {
              id: booking.id,
              to: "completed",
              chargeCents,
              tipCents,
              paymentMethod,
            },
            { onSuccess: onClose },
          )
        }
      />
    ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Owner reassignment: pick a barber and an open slot                  */
/* ------------------------------------------------------------------ */

function ReassignPanel({
  shopId,
  booking,
  timeZone,
}: {
  shopId: string;
  booking: BookingView;
  timeZone: string;
}) {
  const staff = useStaff(shopId);
  const reschedule = useBookingReschedule(shopId);
  const [open, setOpen] = useState(false);
  const [staffId, setStaffId] = useState(booking.staffId ?? "");
  const [date, setDate] = useState(() => localDateOf(new Date(), timeZone));
  const [selectedStart, setSelectedStart] = useState<string | null>(null);

  const dates = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 14 }, (_, index) =>
      localDateOf(addDays(today, index), timeZone),
    );
  }, [timeZone]);

  const barbers = useMemo(
    () =>
      (staff.data?.staff ?? []).filter(
        (person) =>
          person.isActive &&
          (!booking.serviceId || person.serviceIds.includes(booking.serviceId)),
      ),
    [staff.data, booking.serviceId],
  );

  const availability = useQuery({
    queryKey: [
      "reassign-availability",
      booking.shop.slug,
      booking.serviceId,
      date,
      staffId,
    ],
    queryFn: () =>
      publicApi.getAvailability(
        booking.shop.slug,
        booking.serviceId as string,
        date,
        staffId,
      ),
    enabled: open && Boolean(booking.serviceId && staffId),
  });

  const slots = availability.data?.slots ?? [];

  if (!booking.serviceId) return null;

  return (
    <div className="rounded-xl border border-ink-100 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
            Reassign
          </p>
          <p className="text-sm text-ink-600">
            Move this booking to another barber or time.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Close" : "Change"}
        </Button>
      </div>

      {open ? (
        <div className="mt-3 space-y-3">
          <label className="block text-xs font-medium text-ink-500">
            Barber
            <Select
              className="mt-1"
              value={staffId}
              onChange={(event) => {
                setStaffId(event.target.value);
                setSelectedStart(null);
              }}
            >
              {barbers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.displayName}
                </option>
              ))}
            </Select>
          </label>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-500">New date</p>
            <DateStrip
              dates={dates}
              selected={date}
              onSelect={(next) => {
                setDate(next);
                setSelectedStart(null);
              }}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-500">
              Available times
            </p>
            {availability.isLoading ? (
              <p className="text-sm text-ink-400">Loading times…</p>
            ) : slots.length === 0 ? (
              <p className="rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-500">
                No open times with this barber on that day.
              </p>
            ) : (
              <TimeSlotGrid
                slots={slots}
                selected={selectedStart}
                onSelect={setSelectedStart}
                timeZone={timeZone}
              />
            )}
          </div>

          <Button
            className="w-full"
            disabled={!selectedStart}
            loading={reschedule.isPending}
            onClick={() => {
              if (!selectedStart) return;
              reschedule.mutate(
                { id: booking.id, startsAt: selectedStart, staffId },
                {
                  onSuccess: () => {
                    setSelectedStart(null);
                    setOpen(false);
                  },
                },
              );
            }}
          >
            Move booking
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Detail({
  icon,
  label,
}: {
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 text-ink-700">
      <span className="text-ink-400">{icon}</span>
      <span>{label}</span>
    </div>
  );
}

function paymentLabel(method: string): string {
  if (method === "cash") return "Cash";
  if (method === "card") return "Card";
  if (method === "transfer") return "Transfer";
  return method;
}

/** W-001 walk-in / A-001 appointment ticket, optionally with queue position. */
function QueueToken({
  token,
  isWalkIn,
  position,
}: {
  token: string | null;
  isWalkIn: boolean;
  position?: number;
}) {
  if (!token) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums tracking-wide ring-1 ring-inset",
        isWalkIn
          ? "bg-gold-400/15 text-gold-600 ring-gold-400/40"
          : "bg-brand-50 text-brand-700 ring-brand-200",
      )}
    >
      {token}
      {position ? <span className="text-ink-500">#{position}</span> : null}
    </span>
  );
}
