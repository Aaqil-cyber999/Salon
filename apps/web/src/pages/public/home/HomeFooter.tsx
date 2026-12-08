import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";

export function HomeFooter() {
  return (
    <footer className="border-t border-ink-100 bg-paper/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <Logo />
        <p className="text-xs text-ink-400">
          Live availability · Pay at the shop · Made for Sri Lankan barbershops
        </p>
        <div className="flex items-center gap-4">
          <Link
            to="/find-booking"
            className="text-xs font-medium text-ink-500 hover:text-ink-900"
          >
            Find my booking
          </Link>
          <Link
            to="/login"
            className="text-xs font-medium text-ink-500 hover:text-ink-900"
          >
            Shop sign in
          </Link>
        </div>
      </div>
    </footer>
  );
}
