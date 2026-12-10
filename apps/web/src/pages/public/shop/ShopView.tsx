import { Link } from "react-router-dom";
import type { PublicShop } from "@barberbook/shared";
import { Logo } from "../../../components/brand";
import { FavoriteButton } from "../../../components/favorite-button";
import { accentVars } from "../../../lib/theme";
import { BookingPanel } from "./BookingPanel";
import { LiveQueue } from "./LiveQueue";
import { MobileBookingBar } from "./MobileBookingBar";
import { OpeningHoursCard } from "./OpeningHoursCard";
import { ShopHero } from "./ShopHero";
import { todayHoursLabel } from "./opening-hours";
import { useShopBooking } from "./useShopBooking";

export function ShopView({ slug, shop }: { slug: string; shop: PublicShop }) {
  const booking = useShopBooking(slug, shop);
  const suspended = shop.status !== "active";

  return (
    <div style={accentVars(shop.accentColor)} className="min-h-screen pb-28 lg:pb-10">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/find-booking"
              className="text-xs font-medium text-ink-600 hover:text-ink-950 sm:text-sm"
            >
              Find my booking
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
            This shop is not taking online bookings right now. You can still call
            them directly.
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-5xl px-4">
        <ShopHero
          shop={shop}
          todayLabel={todayHoursLabel(shop.workingHours, shop.timezone)}
          live={<LiveQueue shop={shop} />}
        />
        <OpeningHoursCard workingHours={shop.workingHours} />
        <BookingPanel shop={shop} booking={booking} />

        <footer className="mt-10 pb-4 text-center text-xs text-ink-400">
          Powered by{" "}
          <Link to="/" className="font-semibold text-ink-600">
            BarberBook
          </Link>{" "}
          · Made for Sri Lankan barbershops
        </footer>
      </main>

      <MobileBookingBar shop={shop} booking={booking} suspended={suspended} />
    </div>
  );
}
