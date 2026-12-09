import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";

export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <Link to="/find-booking" className="text-sm font-medium text-ink-600">
            Find a booking
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-10">{children}</main>
    </div>
  );
}
