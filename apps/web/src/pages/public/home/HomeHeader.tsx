import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { LanguageSwitcher } from "../../../components/language-switcher";
import { NotificationBell } from "../../../components/notification-bell";
import { ThemeToggle } from "../../../components/theme-toggle";
import { useAuth } from "../../../lib/auth";
import { resolveAuthHome } from "../../../lib/auth-home";
import { useI18n } from "../../../lib/i18n";
import { useMe } from "../../../lib/shop";

export function HomeHeader() {
  const { t } = useI18n();
  const { session } = useAuth();
  const me = useMe();

  /* Someone already signed in sees the way back to their area, not a
   * sign-in button. */
  const role = session ? me.data : undefined;
  const areaLink = role
    ? {
        to: resolveAuthHome(role),
        label: role.isPlatformAdmin
          ? t("Admin")
          : role.memberships.length > 0
            ? t("Dashboard")
            : t("Finish setup"),
      }
    : null;

  return (
    <header className="safe-top sticky top-0 z-40 border-b border-ink-100/80 bg-paper/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-7">
          <Logo responsive />
          <nav
            aria-label={t("Primary")}
            className="hidden items-center gap-5 text-sm font-medium text-ink-600 md:flex"
          >
            <a href="#shops" className="transition hover:text-ink-950">
              {t("Shops")}
            </a>
            <a href="#how-it-works" className="transition hover:text-ink-950">
              {t("How it works")}
            </a>
            <Link to="/find-booking" className="transition hover:text-ink-950">
              {t("Find my booking")}
            </Link>
          </nav>
        </div>

        <div className="relative flex min-w-0 items-center justify-end gap-1.5 sm:gap-2.5">
          <NotificationBell />
          <LanguageSwitcher />
          <ThemeToggle />
          <Link
            to="/find-booking"
            className="whitespace-nowrap px-2 text-xs font-medium text-ink-600 transition hover:text-ink-950 md:hidden"
          >
            {t("Find my booking")}
          </Link>
          {areaLink ? (
            <Link
              to={areaLink.to}
              className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-ink-950 px-4 text-xs font-semibold text-paper shadow-sm transition hover:bg-ink-800 active:scale-[0.98] sm:text-sm"
            >
              {areaLink.label}
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-ink-950 px-4 text-xs font-semibold text-paper shadow-sm transition hover:bg-ink-800 active:scale-[0.98] sm:text-sm"
            >
              {t("Sign in")}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
