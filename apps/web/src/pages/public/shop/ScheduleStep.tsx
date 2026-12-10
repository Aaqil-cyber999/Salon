import type { PublicShop } from "@barberbook/shared";
import { DateStrip, TimeSlotGrid } from "../../../components/booking-controls";
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../../components/ui";
import {
  CalendarIcon,
  ChevronLeftIcon,
} from "../../../components/icons";
import { ApiError } from "../../../lib/api";
import { useI18n } from "../../../lib/i18n";
import type { ShopBooking } from "./useShopBooking";

export function ScheduleStep({
  shop,
  booking,
}: {
  shop: PublicShop;
  booking: ShopBooking;
}) {
  const { t } = useI18n();
  const { daysQuery, slotsQuery, available } = booking;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-900">{t("Pick a day")}</p>
          <p className="text-xs text-ink-500">
            {t("Next 14 days · {service}", {
              service: booking.service?.name ?? "",
            })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => booking.setStep(1)}
          className="text-sm font-medium text-ink-500 hover:text-ink-900"
        >
          {t("Change service")}
        </button>
      </div>

      {daysQuery.isLoading ? (
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[72px] w-[68px] shrink-0" />
          ))}
        </div>
      ) : (
        <DateStrip
          dates={booking.dates}
          selected={booking.date}
          onSelect={booking.selectDate}
          available={available}
          loading={daysQuery.isFetching}
        />
      )}

      <div>
        <p className="text-sm font-semibold text-ink-900">{t("Pick a time")}</p>
        <div className="mt-2">
          {slotsQuery.isLoading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-11" />
              ))}
            </div>
          ) : slotsQuery.isError ? (
            <ErrorState
              message={
                slotsQuery.error instanceof ApiError
                  ? slotsQuery.error.message
                  : t("Could not load times.")
              }
              onRetry={() => void slotsQuery.refetch()}
            />
          ) : slotsQuery.data?.slots.length ? (
            <TimeSlotGrid
              slots={slotsQuery.data.slots}
              selected={booking.slot}
              onSelect={booking.setSlot}
              timeZone={shop.timezone}
            />
          ) : (
            <EmptyState
              icon={<CalendarIcon size={22} />}
              title={
                available?.size
                  ? t("No times left on this day")
                  : t("Closed or fully booked")
              }
              description={
                available?.size
                  ? t("Try the next highlighted date in the strip above.")
                  : t(
                      "There are no open days in the next two weeks. Call the shop if you need a special arrangement.",
                    )
              }
            />
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => booking.setStep(1)}>
          <ChevronLeftIcon size={16} /> {t("Back")}
        </Button>
        <Button
          variant="accent"
          onClick={booking.nextFromStepTwo}
          disabled={!booking.slot}
        >
          {t("Your details")} <ChevronRightIcon size={16} />
        </Button>
      </div>
    </div>
  );
}

function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
