import { useState } from "react";
import { Link } from "react-router-dom";
import type { BookingView, PublicShop } from "@barberbook/shared";
import { Card } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { formatLongDate, formatTime } from "../../../lib/format";
import {
  CalendarIcon,
  ChevronDownIcon,
  ClockIcon,
  PlusIcon,
} from "../../../components/icons";
import { DetailsStep } from "./DetailsStep";
import { ScheduleStep } from "./ScheduleStep";
import { ServiceStep } from "./ServiceStep";
import type { ShopBooking } from "./useShopBooking";
import type { SavedBookingEntry } from "./useExistingBooking";

export function BookingPanel({
  shop,
  booking,
  existingBooking,
  existingToken,
  activeBookings = [],
  historyBookings = [],
  showBookingForm,
  onShowBookingForm,
}: {
  shop: PublicShop;
  booking: ShopBooking;
  existingBooking: BookingView | null;
  existingToken: string | null;
  activeBookings?: SavedBookingEntry[];
  historyBookings?: SavedBookingEntry[];
  showBookingForm: boolean;
  onShowBookingForm: () => void;
}) {
  const { t } = useI18n();
  const [showHistory, setShowHistory] = useState(false);

  const activeList =
    activeBookings.length > 0
      ? activeBookings
      : existingBooking && existingToken
        ? [{ token: existingToken, booking: existingBooking }]
        : [];
  const hasActiveBooking = activeList.length > 0 && !showBookingForm;

  return (
    <section id="book" className="mt-10 scroll-mt-4">
      {hasActiveBooking ? (
        <div className="space-y-3">
          {activeList.map((entry) => (
            <Card key={entry.token} className="overflow-hidden">
              <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-ink-950">
                      {t("My Appointment")}
                    </h2>
                    <p className="text-sm text-ink-500">
                      {t("Your upcoming booking at this shop.")}
                    </p>
                  </div>
                  <CalendarIcon size={20} className="shrink-0 text-ink-400" />
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <div className="space-y-3">
                  <div className="rounded-xl accent-soft p-3.5">
                    <p className="text-sm font-semibold text-ink-900">
                      {entry.booking.serviceName}
                    </p>
                    <p className="mt-1 text-sm text-ink-700">
                      {formatLongDate(entry.booking.startsAt, shop.timezone)}{" "}
                      {t("at")}{" "}
                      {formatTime(entry.booking.startsAt, shop.timezone)}
                      {entry.booking.staffName
                        ? ` ${t("with")} ${entry.booking.staffName}`
                        : ""}
                    </p>
                    <p className="mt-1.5 text-xs text-ink-500">
                      {t("Reference")}: {entry.booking.reference}
                    </p>
                  </div>
                  <Link
                    to={`/b/${entry.token}`}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-paper transition hover:bg-ink-800"
                  >
                    {t("View appointment details")}
                  </Link>
                </div>
              </div>
            </Card>
          ))}

          <button
            type="button"
            onClick={onShowBookingForm}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-paper px-4 py-4 text-sm font-medium text-ink-700 transition hover:border-ink-400 hover:bg-ink-50"
          >
            <PlusIcon size={16} />
            {t("Book an appointment")}
          </button>
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-ink-950">
                  {t("Book an appointment")}
                </h2>
                <p className="text-sm text-ink-500">
                  {t("Takes about a minute.")}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((entry) => (
                  <span
                    key={entry}
                    className={
                      entry === booking.step
                        ? "h-2 w-7 rounded-full accent-bg"
                        : entry < booking.step
                          ? "h-2 w-2 rounded-full bg-brand-300"
                          : "h-2 w-2 rounded-full bg-ink-200"
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          {booking.prefillNotice ? (
            <div
              role="status"
              className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
            >
              {booking.prefillNotice}
            </div>
          ) : null}

          <div className="p-5 sm:p-6">
            {booking.step === 1 ? <ServiceStep shop={shop} booking={booking} /> : null}
            {booking.step === 2 ? <ScheduleStep shop={shop} booking={booking} /> : null}
            {booking.step === 3 ? <DetailsStep shop={shop} booking={booking} /> : null}
          </div>
        </Card>
      )}

      {historyBookings.length > 0 ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowHistory((open) => !open)}
            className="flex w-full items-center justify-between rounded-2xl border border-ink-200 bg-paper px-4 py-3 text-sm font-semibold text-ink-800 transition hover:border-ink-300"
          >
            <span className="inline-flex items-center gap-2">
              <ClockIcon size={16} className="text-ink-500" />
              {t("History")}
              <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600">
                {historyBookings.length}
              </span>
            </span>
            <ChevronDownIcon
              size={16}
              className={`text-ink-500 transition-transform ${showHistory ? "rotate-180" : ""}`}
            />
          </button>
          {showHistory ? (
            <div className="mt-3 space-y-2.5">
              {historyBookings.map((entry) => (
                <Card key={entry.token} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink-900">
                        {entry.booking.serviceName}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-600">
                        {formatLongDate(entry.booking.startsAt, shop.timezone)}{" "}
                        {t("at")}{" "}
                        {formatTime(entry.booking.startsAt, shop.timezone)}
                        {entry.booking.staffName
                          ? ` ${t("with")} ${entry.booking.staffName}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs text-ink-400">
                        {t("Reference")}: {entry.booking.reference}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-ink-600">
                      {t(entry.booking.status.replace("_", " "))}
                    </span>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Link
                      to={`/b/${entry.token}`}
                      className="text-xs font-semibold text-ink-700 underline underline-offset-4 hover:text-ink-950"
                    >
                      {t("View appointment details")}
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
