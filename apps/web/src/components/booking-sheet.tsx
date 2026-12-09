import type { BookingView } from "@barberbook/shared";
import { actionLabel, dashboardActions } from "@barberbook/shared";
import {
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  whatsappLink,
} from "../lib/format";
import { useBookingStatus } from "../lib/booking-actions";
import { cn } from "../lib/cn";
import { Button, Sheet, StatusBadge } from "./ui";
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
}: {
  booking: BookingView;
  timeZone: string;
  onOpen: () => void;
  onQuickAction?: (to: BookingView["status"]) => void;
  busy?: boolean;
  queuePosition?: number;
  highlight?: boolean;
}) {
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
        "surface flex cursor-pointer items-stretch gap-3 p-3.5 text-left transition hover:border-ink-200 hover:shadow-lift",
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
        <p className="mt-0.5 truncate text-sm text-ink-600">
          {booking.serviceName}
          {booking.staffName ? (
            <span className="text-ink-400"> · {booking.staffName}</span>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-ink-400">
          {formatMoney(booking.totalCents, booking.shop.currency)} · pay at shop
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
            {actionLabel(quick)}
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
}: {
  shopId: string;
  booking: BookingView | null;
  timeZone: string;
  onClose: () => void;
}) {
  const status = useBookingStatus(shopId);

  if (!booking) return null;

  const actions = dashboardActions(booking.status);
  const canChange = actions.length > 0;
  const address = [booking.shop.addressLine, booking.shop.city]
    .filter(Boolean)
    .join(", ");

  return (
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
                  onClick={() => status.mutate({ id: booking.id, to })}
                >
                  {actionLabel(to)}
                </Button>
              ))}
            </div>
            {actions.includes("cancelled") || actions.includes("rejected") ? (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-400 hover:text-danger-600"
                onClick={() => {
                  const reason = window.prompt(
                    "Reason (optional). The customer may see this.",
                    "",
                  );
                  if (reason === null) return;
                  const target = actions.includes("rejected")
                    ? "rejected"
                    : "cancelled";
                  status.mutate({ id: booking.id, to: target, reason });
                }}
              >
                <XIcon size={13} /> Cancel with a reason
              </button>
            ) : null}
          </div>
        ) : (
          <Button variant="secondary" className="w-full" onClick={onClose}>
            Close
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
