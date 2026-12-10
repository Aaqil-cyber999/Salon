import type { PublicShop } from "@barberbook/shared";
import { Card } from "../../../components/ui";
import { useI18n } from "../../../lib/i18n";
import { DetailsStep } from "./DetailsStep";
import { ScheduleStep } from "./ScheduleStep";
import { ServiceStep } from "./ServiceStep";
import type { ShopBooking } from "./useShopBooking";

export function BookingPanel({
  shop,
  booking,
}: {
  shop: PublicShop;
  booking: ShopBooking;
}) {
  const { t } = useI18n();

  return (
    <section id="book" className="mt-10 scroll-mt-4">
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
    </section>
  );
}
