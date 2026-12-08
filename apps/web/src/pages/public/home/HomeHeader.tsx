import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";

export function HomeHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-ink-100 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
        <Logo />
        <Link
          to="/find-booking"
          className="text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          Find my booking
        </Link>
      </div>
    </header>
  );
}
