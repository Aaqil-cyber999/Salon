import {
  MapPinIcon,
  ScissorsIcon,
  WalletIcon,
} from "../../../components/icons";
import { useI18n } from "../../../lib/i18n";

const steps = [
  {
    icon: <MapPinIcon size={18} />,
    title: "Pick a shop",
    body: "Browse barbershops near you.",
  },
  {
    icon: <ScissorsIcon size={18} />,
    title: "Choose service & time",
    body: "See live slots and pick a barber.",
  },
  {
    icon: <WalletIcon size={18} />,
    title: "Pay at the shop",
    body: "No app and no online payment.",
  },
];

export function BookingSteps() {
  const { t } = useI18n();

  return (
    <section
      id="how-it-works"
      className="border-b border-ink-100 bg-paper/60 scroll-mt-20"
    >
      <div className="mx-auto max-w-6xl px-4 py-4 sm:py-6">
        {/* Mobile: one continuously running line of steps. */}
        <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)] motion-reduce:overflow-x-auto sm:hidden">
          <div className="flex w-max animate-marquee motion-reduce:animate-none">
            <TickerGroup />
            <TickerGroup duplicate />
          </div>
        </div>

        {/* Tablet and up: a calm three-column strip. */}
        <ol className="hidden gap-3 sm:grid sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="flex items-center gap-3">
              <span className="theme-light flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-gold-400">
                {step.icon}
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-950">
                  <span className="mr-1.5 text-ink-300">{index + 1}.</span>
                  {t(step.title)}
                </p>
                <p className="text-xs text-ink-500">{t(step.body)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function TickerGroup({ duplicate = false }: { duplicate?: boolean }) {
  const { t } = useI18n();

  return (
    <ul
      aria-hidden={duplicate || undefined}
      className="flex shrink-0 items-center gap-6 pr-6"
    >
      {steps.map((step, index) => (
        <li key={step.title} className="flex items-center gap-2">
          <span className="theme-light flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-950 text-gold-400">
            {step.icon}
          </span>
          <span className="whitespace-nowrap text-sm font-medium text-ink-800">
            <span className="mr-1 text-ink-300">{index + 1}.</span>
            {t(step.title)}
          </span>
        </li>
      ))}
    </ul>
  );
}
