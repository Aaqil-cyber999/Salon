import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { useMe } from "../../lib/shop";
import { useI18n } from "../../lib/i18n";
import { Logo } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import { Button, Card } from "../../components/ui";
import { ClockIcon, LogOutIcon } from "../../components/icons";

/** Shown to shop owners whose shop is still waiting for platform approval. */
export function PendingApproval() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const me = useMe();

  return (
    <div className="min-h-screen bg-cream">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          {user?.email ? (
            <span className="hidden text-xs text-ink-400 sm:inline">
              {user.email}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
          >
            <LogOutIcon size={15} /> {t("Sign out")}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 py-16">
        <Card className="p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ClockIcon size={22} />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-ink-950">
            {t("Waiting for approval")}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-500">
            {t(
              "Your email is confirmed and your shop request has been received. A platform administrator has to approve the shop before your dashboard and public booking page go live.",
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              loading={me.isFetching}
              onClick={() => void me.refetch()}
            >
              {t("Check again")}
            </Button>
            <Link
              to="/"
              className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-ink-600 transition hover:bg-ink-100 hover:text-ink-950"
            >
              {t("Back to home")}
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
