import {
  MapPinIcon,
  ScissorsIcon,
  WalletIcon,
} from "../../../components/icons";
import { useI18n } from "../../../lib/i18n";

const steps = [
  {
    num: "01",
    icon: <MapPinIcon size={18} />,
    title: "Pick a shop",
    body: "Browse local barbershops and check live queue wait times.",
  },
  {
    num: "02",
    icon: <ScissorsIcon size={18} />,
    title: "Choose barber & time",
    body: "Reserve a slot ahead or grab a walk-in token in seconds.",
  },
  {
    num: "03",
    icon: <WalletIcon size={18} />,
    title: "Pay at the shop",
    body: "No app download and no online prepayment required.",
  },
];

export function BookingSteps() {
  const { t } = useI18n();

  return (
    <section
      id="how-it-works"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-8 sm:py-10"
    >
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {steps.map((step) => (
          <div
            key={step.num}
            className="group relative overflow-hidden rounded-2xl border border-ink-100 bg-paper p-5 shadow-sm transition hover:border-brand-200 hover:shadow-lift"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-brand-500 group-hover:text-white dark:bg-brand-500/15 dark:text-brand-300">
                {step.icon}
              </span>
              <span className="font-mono text-xs font-semibold tracking-widest text-ink-300">
                {step.num}
              </span>
            </div>
            <h3 className="mt-4 text-base font-semibold text-ink-950">
              {t(step.title)}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-500">
              {t(step.body)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
