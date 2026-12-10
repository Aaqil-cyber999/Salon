import type { PublicShop } from "@barberbook/shared";
import { Button } from "../../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
} from "../../../components/icons";
import { formatMoney, formatTime } from "../../../lib/format";
import { useI18n } from "../../../lib/i18n";
import type { ShopBooking } from "./useShopBooking";

export function MobileBookingBar({
  shop,
  booking,
  suspended,
}: {
  shop: PublicShop;
  booking: ShopBooking;
  suspended: boolean;
}) {
  const { t } = useI18n();
  const { service, slot, step, create } = booking;

  const slotLabel = slot
    ? `${new Date(slot).toLocaleDateString("en-LK", {
        timeZone: shop.timezone,
        weekday: "short",
        day: "numeric",
        month: "short",
      })} · ${formatTime(slot, shop.timezone)}`
    : null;

  const subtitle =
    slotLabel ??
    (service
      ? formatMoney(service.totalCents, shop.currency)
      : t("{count} services", { count: shop.services.length }));

  return (
    <div className="safe-bar-x safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-paper/95 pt-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900">
            {service ? service.name : t("Choose a service")}
          </p>
          <p className="truncate text-xs text-ink-500">{subtitle}</p>
        </div>
        {step === 1 ? (
          <Button
            variant="accent"
            disabled={!booking.serviceId || suspended}
            onClick={() => {
              booking.nextFromStepOne();
              booking.scrollToBook();
            }}
          >
            <CalendarIcon size={16} /> {t("Choose a time")}
          </Button>
        ) : step === 2 ? (
          <Button
            variant="accent"
            disabled={!slot || suspended}
            onClick={() => {
              booking.nextFromStepTwo();
              booking.scrollToBook();
            }}
          >
            {t("Your details")} <ChevronRightIcon size={16} />
          </Button>
        ) : (
          <Button
            type="submit"
            form="booking-details-form"
            variant="accent"
            loading={create.isPending}
            disabled={suspended}
          >
            {create.isPending ? t("Confirming") : t("Confirm booking")}{" "}
            {create.isPending ? null : <CheckIcon size={16} />}
          </Button>
        )}
      </div>
    </div>
  );
}
