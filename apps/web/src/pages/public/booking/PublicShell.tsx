import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { BackLink } from "../../../components/back-link";
import { LanguageSwitcher } from "../../../components/language-switcher";
import { useI18n } from "../../../lib/i18n";

export function PublicShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();

  return (
    <div className="min-h-screen">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-1 px-4 py-3">
          <BackLink />
          <Logo to="/" responsive />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <LanguageSwitcher compact />
            <Link
              to="/find-booking"
              className="whitespace-nowrap text-sm font-medium text-ink-600"
            >
              {t("Find a booking")}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-10">{children}</main>
    </div>
  );
}
