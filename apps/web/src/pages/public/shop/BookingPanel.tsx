import { Link } from "react-router-dom";
import type { BookingView, PublicShop } from "@barberbook/shared";
import { Card } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { formatLongDate, formatTime } from "../../../lib/format";
import { CalendarIcon, PlusIcon } from "../../../components/icons";
import { DetailsStep } from "./DetailsStep";
import { ScheduleStep } from "./ScheduleStep";
import { ServiceStep } from "./ServiceStep";
import type { ShopBooking } from "./useShopBooking";

export function BookingPanel({
  shop,
  booking,
  existingBooking,
  existingToken,
  showBookingForm,
  onShowBookingForm,
}: {
  shop: PublicShop;
  booking: ShopBooking;
  existingBooking: BookingView | null;
  existingToken: string | null;
  showBookingForm: boolean;
  onShowBookingForm: () => void;
}) {
  const { t } = useI18n();

  const hasActiveBooking = existingBooking && existingToken && !showBookingForm;

  return (
    <section id="book" className="mt-10 scroll-mt-4">
      {hasActiveBooking ? (
        <div className="space-y-3">
          <Card className="overflow-hidden">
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
                    {existingBooking.serviceName}
                  </p>
                  <p className="mt-1 text-sm text-ink-700">
                    {formatLongDate(existingBooking.startsAt, shop.timezone)}{" "}
                    {t("at")}{" "}
                    {formatTime(existingBooking.startsAt, shop.timezone)}
                    {existingBooking.staffName
                      ? ` ${t("with")} ${existingBooking.staffName}`
                      : ""}
                  </p>
                  <p className="mt-1.5 text-xs text-ink-500">
                    {t("Reference")}: {existingBooking.reference}
                  </p>
                </div>
                <Link
                  to={`/b/${existingToken}`}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-ink-950 px-4 text-sm font-medium text-paper transition hover:bg-ink-800"
                >
                  {t("View appointment details")}
                </Link>
              </div>
            </div>
          </Card>

          <button
            type="button"
            onClick={onShowBookingForm}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-300 bg-paper px-4 py-4 text-sm font-medium text-ink-700 transition hover:border-ink-400 hover:bg-ink-50"
          >
            <PlusIcon size={16} />
            {t("Book another appointment")}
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
    </section>
  );
}
