import { Link } from "react-router-dom";
import { ShopMark } from "../../../components/brand";
import { Card, StatusBadge } from "../../../components/ui";
import {
  AlertIcon,
  CalendarIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  WhatsAppIcon,
} from "../../../components/icons";
import {
  formatDuration,
  formatLongDate,
  formatMoney,
  formatTime,
  mapsLink,
  whatsappLink,
} from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";
import type { BookingResponse } from "../../../types";
import { BookingRow } from "./BookingRow";

export function BookingSummaryCard({
  booking,
  timeZone,
}: {
  booking: BookingResponse["booking"];
  timeZone: string;
}) {
  const { shop } = booking;
  const { t } = useI18n();
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");
  const cancelled =
    booking.status === "cancelled" || booking.status === "rejected";

  return (
    <Card className="overflow-hidden">
      <div className="accent-bg px-5 py-6 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest opacity-75">
              {t("Booking reference")}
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
                  <PhoneIcon size={13} /> {t("Call shop")}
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
          <BookingRow label={t("Service")} value={booking.serviceName} />
          <BookingRow
            label={t("Barber")}
            value={booking.staffName ?? t("Any barber")}
          />
          <BookingRow
            label={t("Duration")}
            value={formatDuration(booking.durationMinutes)}
          />
          {booking.queueToken ? (
            <BookingRow label={t("Queue token")} value={booking.queueToken} />
          ) : null}
          <BookingRow label={t("Name")} value={booking.customerName} />
          <BookingRow label={t("Phone")} value={booking.customerPhone} />
          {booking.customerNote ? (
            <BookingRow label={t("Your note")} value={booking.customerNote} />
          ) : null}
        </div>

        <div className="space-y-2 px-5 py-4 text-sm">
          <BookingRow
            label={t("Service price")}
            value={formatMoney(booking.servicePriceCents, shop.currency)}
          />
          <BookingRow
            label={t("Appointment fee")}
            value={
              booking.appointmentFeeCents === 0
                ? t("Free")
                : formatMoney(booking.appointmentFeeCents, shop.currency)
            }
          />
          <div className="flex items-center justify-between border-t border-ink-100 pt-2.5 text-base font-semibold text-ink-950">
            <span>{t("Pay at the shop")}</span>
            <span className="tabular-nums">
              {formatMoney(booking.totalCents, shop.currency)}
            </span>
          </div>
          {shop.feePolicyText ? (
            <p className="pt-1 text-xs leading-relaxed text-ink-500">
              {shop.feePolicyText}
            </p>
          ) : null}
        </div>

        {cancelled ? (
          <div className="flex items-start gap-2 px-5 py-4 text-sm text-danger-600">
            <AlertIcon size={16} className="mt-0.5" />
            <p>
              {t(
                "This booking is {status}{reason}. You are welcome to book a new time.",
                {
                  status: t(booking.status === "rejected" ? "Rejected" : "Cancelled"),
                  reason: booking.cancelReason ? `: ${booking.cancelReason}` : ".",
                },
              )}
            </p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
