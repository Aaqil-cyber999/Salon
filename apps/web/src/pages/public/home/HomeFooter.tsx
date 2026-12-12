import { Link } from "react-router-dom";
import { Logo } from "../../../components/brand";
import { useI18n } from "../../../lib/i18n";
import {
  CheckIcon,
  ChevronRightIcon,
  HeartIcon,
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
    <footer className="relative overflow-hidden border-t border-ink-100 bg-paper/80">
      <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-brand-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-gold-400/15 blur-3xl" />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-16 right-6 hidden rotate-12 text-ink-900/[0.04] sm:block"
      >
        <ScissorsIcon size={240} />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-500">
              {t(
                "Your next cut is one tap away. Real availability from local barbershops — grab a slot, walk in, and pay at the shop.",
              )}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {guarantees.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-cream/50 px-2.5 py-1 text-[11px] font-medium text-ink-600"
                >
                  <CheckIcon size={11} className="text-brand-600" />
                  {t(item)}
                </span>
              ))}
            </div>
          </div>

          <nav aria-label={t("Customers")}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
              {t("Customers")}
            </p>
            <ul className="mt-4 space-y-2.5">
              {customerLinks.map((link) => (
                <li key={link.label}>
                  {link.href ? (
                    <a
                      href={link.href}
                      className="text-sm text-ink-600 transition hover:text-ink-950"
                    >
                      {t(link.label)}
                    </a>
                  ) : (
                    <Link
                      to={link.to ?? "/"}
                      className="text-sm text-ink-600 transition hover:text-ink-950"
                    >
                      {t(link.label)}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={t("For barbershops")}>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">
              {t("For barbershops")}
            </p>
            <ul className="mt-4 space-y-2.5">
              {shopLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="text-sm text-ink-600 transition hover:text-ink-950"
                  >
                    {t(link.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="rounded-2xl border border-ink-200 bg-cream/70 p-5">
            <span className="theme-light flex h-10 w-10 items-center justify-center rounded-xl bg-gold-400 text-ink-950">
              <HeartIcon size={18} />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink-950">
              {t("Keep your barber close")}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">
              {t(
                "Tap the heart on any shop and it stays in your favourites — no more searching for the same place every time.",
              )}
            </p>
            <a
              href="#shops"
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 transition hover:text-brand-800"
            >
              {t("Find a shop")}
              <ChevronRightIcon size={13} />
            </a>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-ink-100 pt-6 text-xs text-ink-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} bookbarber.lk ·{" "}
            {t("Made for Sri Lankan barbershops")}
          </p>
          <p className="inline-flex items-center gap-1.5">
            <HeartIcon size={12} className="text-danger-500" fill="currentColor" />
            {t("No apps, no online payment — just good cuts.")}
          </p>
        </div>
      </div>
    </footer>
  );
}
