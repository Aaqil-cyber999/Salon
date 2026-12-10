import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import { useI18n } from "../../lib/i18n";
import { Card } from "../../components/ui";
import { CheckIcon } from "../../components/icons";

const points = [
  "Live availability that never double-books a barber",
  "Walk-ins, approvals and today's queue in one screen",
  "Share your booking link on WhatsApp and Instagram",
  "Built for Sri Lankan phone numbers and LKR pricing",
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <Logo />
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher compact />
          <Link
            to="/"
            className="text-sm font-medium text-ink-500 hover:text-ink-950"
          >
            {t("Back to home")}
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-4 py-6 lg:grid-cols-2 lg:items-center lg:py-16">
        <section className="hidden lg:block">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            {t("Built for barbershops")}
          </p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight text-ink-950">
            {t("Your chairs, booked.")}
            <br />
            {t("Your day, calm.")}
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-ink-500">
            {t(
              "bookbarber.lk gives Sri Lankan barbershops a booking page customers actually use, and a dashboard that keeps the day moving.",
            )}
          </p>
          <ul className="mt-7 space-y-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm text-ink-700">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                  <CheckIcon size={13} />
                </span>
                {t(point)}
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto w-full max-w-md">
          <Card className="p-6 sm:p-8">
            <h2 className="text-2xl font-semibold text-ink-950">{t(title)}</h2>
            {subtitle ? (
              <p className="mt-1 text-sm leading-relaxed text-ink-500">
                {t(subtitle)}
              </p>
            ) : null}
            <div className="mt-6">{children}</div>
          </Card>
          {footer ? <div className="mt-4 text-center text-sm">{footer}</div> : null}
        </section>
      </main>
    </div>
  );
}
