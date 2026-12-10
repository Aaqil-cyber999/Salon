import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { LanguageSwitcher } from "../../../components/language-switcher";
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
    <header className="safe-top sticky top-0 z-30 border-b border-ink-100 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3.5">
        <Logo responsive />
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-3">
          <LanguageSwitcher />
          <ThemeToggle />
          <Link
            to="/find-booking"
            className="whitespace-nowrap text-xs font-medium text-ink-600 hover:text-ink-950 sm:text-sm"
          >
            {t("Find my booking")}
          </Link>
          {areaLink ? (
            <Link
              to={areaLink.to}
              className="inline-flex h-9 items-center whitespace-nowrap rounded-xl bg-ink-950 px-3.5 text-sm font-medium text-paper transition hover:bg-ink-800 sm:px-4"
            >
              {areaLink.label}
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-9 items-center whitespace-nowrap rounded-xl bg-ink-950 px-3.5 text-sm font-medium text-paper transition hover:bg-ink-800 sm:px-4"
            >
              {t("Sign in")}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
