import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";

export function HomeHeader() {
  return (
    <header className="border-b border-ink-100 bg-paper/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
        <Logo />
        <nav className="flex items-center gap-2 sm:gap-4">
          <Link
            to="/find-booking"
            className="text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            Find a booking
          </Link>
          <Link
            to="/login"
            className="text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            Shop sign in
          </Link>
          <Link
            to="/signup"
            className="hidden rounded-xl bg-ink-950 px-3.5 py-2 text-sm font-medium text-paper hover:bg-ink-800 sm:inline-flex"
          >
            Start free
          </Link>
        </nav>
      </div>
    </header>
  );
}
