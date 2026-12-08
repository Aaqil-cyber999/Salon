import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { PhoneIcon } from "../../../components/icons";

export function HomeFooter() {
  return (
    <footer className="border-t border-ink-100 bg-paper/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="text-xs text-ink-400">
            Booking for Sri Lankan barbershops
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-500">
          <Link to="/find-booking" className="hover:text-ink-900">
            Find a booking
          </Link>
          <Link to="/login" className="hover:text-ink-900">
            Shop sign in
          </Link>
          <Link to="/signup" className="hover:text-ink-900">
            Start free
          </Link>
          <span className="inline-flex items-center gap-1.5 text-ink-400">
            <PhoneIcon size={13} /> Pay at the shop
          </span>
        </div>
      </div>
    </footer>
  );
}
