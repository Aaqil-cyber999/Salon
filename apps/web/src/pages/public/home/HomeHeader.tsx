import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { ThemeToggle } from "../../../components/theme-toggle";

export function HomeHeader() {
  return (
    <header className="safe-top sticky top-0 z-30 border-b border-ink-100 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3.5">
        <Logo responsive />
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <ThemeToggle />
          <Link
            to="/find-booking"
            className="whitespace-nowrap text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            Find my booking
          </Link>
          <Link
            to="/login"
            className="inline-flex h-9 items-center whitespace-nowrap rounded-xl bg-ink-950 px-3.5 text-sm font-medium text-paper transition hover:bg-ink-800 sm:px-4"
          >
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}
