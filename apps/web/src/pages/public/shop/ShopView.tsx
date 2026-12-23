import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import type { PublicShop } from "@barberbook/shared";
import { Logo } from "../../../components/brand";
import { BackLink } from "../../../components/back-link";
import { FavoriteButton } from "../../../components/favorite-button";
import { LanguageSwitcher } from "../../../components/language-switcher";
import { useI18n } from "../../../lib/i18n";
import { useQueueRealtime } from "../../../lib/queue-realtime";
import { accentVars } from "../../../lib/theme";
import { ShopChooser } from "../home/ShopChooser";
import { BookingPanel } from "./BookingPanel";
import { LiveQueue } from "./LiveQueue";
import { MobileBookingBar } from "./MobileBookingBar";
import { OpeningHoursCard } from "./OpeningHoursCard";
import { ShopHero } from "./ShopHero";
import { todayHoursLabel } from "./opening-hours";
import { useShopBooking } from "./useShopBooking";
import { useExistingBooking } from "./useExistingBooking";

export function ShopView({ slug, shop }: { slug: string; shop: PublicShop }) {
  const { t } = useI18n();
  const booking = useShopBooking(slug, shop);
  const existing = useExistingBooking(slug);
  const suspended = shop.status !== "active";
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showBookingForm, setShowBookingForm] = useState(false);

  useQueueRealtime(shop.id, true, () => {
    void queryClient.invalidateQueries({ queryKey: ["existing-booking", slug] });
  });

  /* The home directory passes `showChooser` so the walk-in / appointment
   * chooser appears after the shop page has opened. Shared links and direct
   * visits skip it. If the customer already has an active appointment, the
   * chooser is suppressed — they see "My Appointment" instead. */
  const [chooserOpen, setChooserOpen] = useState(false);

  useEffect(() => {
    const state = location.state as { showChooser?: boolean } | null;
    if (!state?.showChooser) return;
    /* Drop the flag so a refresh or back navigation does not reopen it. */
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    });
    if (existing.isLoading) return;
    if (!existing.booking) setChooserOpen(true);
  }, [location, navigate, existing.isLoading, existing.booking]);

  return (
    <div
      style={accentVars(shop.accentColor)}
      className="bb-page-enter min-h-screen pb-28 lg:pb-10"
    >
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-3">
          <BackLink />
          <Logo to="/" responsive />
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <LanguageSwitcher compact />
            <Link
              to="/find-booking"
              className="whitespace-nowrap text-xs font-medium text-ink-600 hover:text-ink-950 sm:text-sm"
            >
              {t("Find my booking")}
            </Link>
            <FavoriteButton
              shop={{ id: shop.id, slug: shop.slug, name: shop.name }}
            />
          </div>
        </div>
      </header>

      {suspended ? (
        <div className="mx-auto mt-4 max-w-5xl px-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {t(
              "This shop is not taking online bookings right now. You can still call them directly.",
            )}
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-5xl px-4">
        <ShopHero
          shop={shop}
          todayLabel={t(todayHoursLabel(shop.workingHours, shop.timezone))}
        />
        <div className="mt-4">
          <LiveQueue shop={shop} />
        </div>
        <OpeningHoursCard
          workingHours={shop.workingHours}
          slug={shop.slug}
          allowWalkIns={shop.allowWalkIns}
        />
        <BookingPanel
          shop={shop}
          booking={booking}
          existingBooking={existing.booking}
          existingToken={existing.token}
          activeBookings={existing.activeBookings}
          historyBookings={existing.historyBookings}
          showBookingForm={showBookingForm}
          onShowBookingForm={() => setShowBookingForm(true)}
        />

        <footer className="mt-10 pb-4 text-center text-xs text-ink-400">
          Powered by{" "}
          <Link to="/" className="font-semibold text-ink-600">
            bookbarber.lk
          </Link>{" "}
          · {t("Made for Sri Lankan barbershops")}
        </footer>
      </main>

      <MobileBookingBar shop={shop} booking={booking} suspended={suspended} />

      <ShopChooser
        shop={shop}
        open={chooserOpen}
        onClose={() => setChooserOpen(false)}
        onShopPage
      />
    </div>
  );
}
