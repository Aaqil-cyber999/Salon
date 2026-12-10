import type { PublicShop } from "@barberbook/shared";
import { Button } from "../../../components/ui";
import { CalendarIcon } from "../../../components/icons";
import { formatMoney } from "../../../lib/format";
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
  const { service } = booking;

  return (
    <div className="safe-bar-x safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-paper/95 pt-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-900">
            {service ? service.name : t("Choose a service")}
          </p>
          <p className="text-xs text-ink-500">
            {service
              ? formatMoney(service.totalCents, shop.currency)
              : t("{count} services", { count: shop.services.length })}
          </p>
        </div>
        <Button
          variant="accent"
          onClick={booking.scrollToBook}
          disabled={suspended}
        >
          <CalendarIcon size={16} /> {t("Book appointment")}
        </Button>
      </div>
    </div>
  );
}
