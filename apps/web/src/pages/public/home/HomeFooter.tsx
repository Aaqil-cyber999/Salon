import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { useI18n } from "../../../lib/i18n";
import {
  CheckIcon,
  ChevronRightIcon,
  ScissorsIcon,
} from "../../../components/icons";

const customerLinks: Array<{ label: string; href?: string; to?: string }> = [
  { label: "Browse shops", href: "#shops" },
  { label: "How booking works", href: "#how-it-works" },
  { label: "Find my booking", to: "/find-booking" },
];

const shopLinks: Array<{ label: string; to: string }> = [
  { label: "List your shop", to: "/list-your-shop" },
  { label: "Shop sign in", to: "/login" },
  { label: "Try the demo shop", to: "/shop/ceylon-fade" },
];

const guarantees = ["Live availability", "Pay at the shop", "No app needed"];

export function HomeFooter() {
  const { t } = useI18n();

  return (
    <footer className="theme-light relative overflow-hidden bg-ink-950 text-paper">
      <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-brand-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-gold-400/10 blur-3xl" />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-16 right-6 hidden rotate-12 text-white/[0.03] sm:block"
      >
        <ScissorsIcon size={240} />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-paper/65">
              {t(
                "Your next cut is one tap away. Real availability from local barbershops — grab a slot, walk in, and pay at the shop.",
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {guarantees.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1 rounded-full border border-paper/15 bg-paper/5 px-2.5 py-1 text-[11px] font-medium text-paper/80"
                >
                  <CheckIcon size={11} className="text-emerald-400" />
                  {t(item)}
                </span>
              ))}
            </div>
          </div>

          <nav aria-label={t("Customers")}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-paper/45">
              {t("Customers")}
            </p>
            <ul className="mt-4 space-y-2.5">
              {customerLinks.map((link) => (
                <li key={link.label}>
                  {link.href ? (
                    <a
                      href={link.href}
                      className="text-sm text-paper/75 transition hover:text-paper"
                    >
                      {t(link.label)}
                    </a>
                  ) : (
                    <Link
                      to={link.to ?? "/"}
                      className="text-sm text-paper/75 transition hover:text-paper"
                    >
                      {t(link.label)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={t("For barbershops")}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-paper/45">
              {t("For barbershops")}
            </p>
            <ul className="mt-4 space-y-2.5">
              {shopLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="text-sm text-paper/75 transition hover:text-paper"
                  >
                    {t(link.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="rounded-2xl border border-paper/10 bg-paper/5 p-5">
            <p className="text-sm font-semibold text-paper">
              {t("Run a barbershop?")}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-paper/65">
              {t(
                "Manage appointments and live walk-in queues from one simple dashboard.",
              )}
            </p>
            <Link
              to="/list-your-shop"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-paper px-3.5 py-2 text-xs font-semibold text-ink-950 transition hover:bg-paper/90"
            >
              {t("List your shop")}
              <ChevronRightIcon size={14} />
            </Link>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 pt-6 text-xs text-paper/45">
          <p>© {new Date().getFullYear()} bookbarber.lk</p>
          <p>{t("Made for Sri Lankan barbershops")}</p>
        </div>
      </div>
    </footer>
  );
}
