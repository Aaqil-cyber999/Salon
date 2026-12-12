import { Link } from "react-router-dom";
import { Logo } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { LanguageSwitcher } from "../../components/language-switcher";
import { buttonClasses, Card } from "../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  MailIcon,
  PhoneIcon,
  ShareIcon,
  UsersIcon,
  WalletIcon,
  WhatsAppIcon,
} from "../../components/icons";
import { useI18n } from "../../lib/i18n";

const WHATSAPP = "94779560026";
const PHONE_PRIMARY = "+94779560026";
const PHONE_ALT = "+94714560026";
const EMAIL = "aaqils766@gmail.com";

const features = [
  {
    icon: CalendarIcon,
    title: "Online bookings, 24/7",
    body: "Customers see your real free times and book in under a minute. No calls while you are cutting.",
  },
  {
    icon: UsersIcon,
    title: "Walk-in queue",
    body: "Give walk-ins a live token and an honest wait time, so nobody crowds the door.",
  },
  {
    icon: ClockIcon,
    title: "Automatic reminders",
    body: "A day before and an hour before, customers get a reminder with your shop name and time.",
  },
  {
    icon: WalletIcon,
    title: "Pay at the shop",
    body: "No card fees, no payout delays. Customers pay you directly, the way you already work.",
  },
  {
    icon: ShareIcon,
    title: "One link for everything",
    body: "Share your shop link on WhatsApp, Instagram or Google. It works without customers installing an app.",
  },
  {
    icon: CheckIcon,
    title: "Your own dashboard",
    body: "See today's chair, upcoming bookings, your barbers, services and hours from your phone.",
  },
];

const steps = [
  {
    title: "Register your shop",
    body: "Create the shop, add your services, barbers and opening hours. It takes a few minutes.",
  },
  {
    title: "Share your booking link",
    body: "Put it on WhatsApp, social media or a QR code at the counter. Customers book from any phone.",
  },
  {
    title: "Run your day",
    body: "Bookings, walk-ins and reminders land in one place. You keep serving; the app keeps the schedule.",
  },
];

export default function ListYourShopPage() {
  const { t } = useI18n();
  const whatsappText = encodeURIComponent(
    "Hi bookbarber.lk, I would like to register my barbershop.",
  );

  return (
    <div className="min-h-screen">
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <Logo />
          <LanguageSwitcher compact />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <BackLink />

        <section className="relative mt-4 overflow-hidden rounded-3xl border border-ink-100 bg-gradient-to-br from-brand-50 via-cream to-paper px-5 py-8 sm:px-8 sm:py-10">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-500/10 blur-2xl" />
          <p className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-paper/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
            {t("For barbershops")}
          </p>
          <h1 className="mt-4 max-w-xl text-3xl font-semibold leading-tight text-ink-950 sm:text-4xl">
            {t("Put your barbershop online — without the paperwork.")}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600 sm:text-base">
            {t(
              "bookbarber.lk is a booking app made for Sri Lankan barbershops. Your customers book from any phone, your chair stays full, and you run the day from one simple dashboard.",
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/signup"
              className={buttonClasses({ variant: "accent", size: "lg" })}
            >
              {t("Register your shop")}
            </Link>
            <a
              href={`https://wa.me/${WHATSAPP}?text=${whatsappText}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary", size: "lg" })}
            >
              <WhatsAppIcon size={16} /> {t("Chat on WhatsApp")}
            </a>
          </div>
          <p className="mt-3 text-xs text-ink-500">
            {t("Prefer to talk first? Call us — we can set it up with you.")}
          </p>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-ink-950">
            {t("What you get")}
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <Card key={feature.title} className="p-4">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <feature.icon size={18} />
                </span>
                <p className="mt-3 text-sm font-semibold text-ink-900">
                  {t(feature.title)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-500">
                  {t(feature.body)}
                </p>
              </Card>
            ))}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-ink-950">
            {t("How it works")}
          </h2>
          <ol className="mt-3 space-y-3">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-3 rounded-2xl border border-ink-100 bg-paper/70 p-4"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-950 text-xs font-semibold text-paper">
                  {index + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900">
                    {t(step.title)}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-500">
                    {t(step.body)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-ink-950">
            {t("Register or ask anything")}
          </h2>
          <Card className="mt-3 divide-y divide-ink-100 p-0">
            <div className="flex flex-wrap items-center gap-3 p-4">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#25D366]/10 text-[#128C7E]">
                <WhatsAppIcon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-900">
                  {t("WhatsApp or call")}
                </p>
                <a
                  href={`https://wa.me/${WHATSAPP}?text=${whatsappText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-ink-950"
                >
                  077 956 0026
                </a>
              </div>
              <div className="flex gap-2">
                <a
                  href={`https://wa.me/${WHATSAPP}?text=${whatsappText}`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <WhatsAppIcon size={14} /> {t("WhatsApp")}
                </a>
                <a
                  href={`tel:${PHONE_PRIMARY}`}
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <PhoneIcon size={14} /> {t("Call")}
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-4">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink-50 text-ink-600">
                <PhoneIcon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-900">
                  {t("Another number")}
                </p>
                <a
                  href={`tel:${PHONE_ALT}`}
                  className="text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-ink-950"
                >
                  071 456 0026
                </a>
              </div>
              <a
                href={`tel:${PHONE_ALT}`}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <PhoneIcon size={14} /> {t("Call")}
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-4">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ink-50 text-ink-600">
                <MailIcon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink-900">
                  {t("Email")}
                </p>
                <a
                  href={`mailto:${EMAIL}`}
                  className="break-all text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-ink-950"
                >
                  {EMAIL}
                </a>
              </div>
              <a
                href={`mailto:${EMAIL}?subject=${encodeURIComponent(
                  "Register my barbershop on bookbarber.lk",
                )}`}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                {t("Send email")}
              </a>
            </div>
          </Card>
        </section>

        <div className="mt-8 rounded-2xl border border-ink-100 bg-paper/60 p-4 text-xs leading-relaxed text-ink-500">
          <p className="font-semibold text-ink-700">
            {t("Already set up your shop?")}
          </p>
          <p className="mt-1">
            {t("Open your dashboard from the sign-in page.")}{" "}
            <Link
              to="/login"
              className="font-semibold text-ink-900 underline underline-offset-4"
            >
              {t("Shop sign in")}
            </Link>
          </p>
        </div>

        <p className="mt-8 text-center text-xs text-ink-400">
          {t("Made for Sri Lankan barbershops")} · bookbarber.lk
        </p>
      </main>
    </div>
  );
}
