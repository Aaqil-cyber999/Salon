import {
  MapPinIcon,
  ScissorsIcon,
  WalletIcon,
} from "../../../components/icons";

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
  return (
    <section className="border-b border-ink-100 bg-paper/60">
      <ol className="mx-auto grid max-w-6xl gap-3 px-4 py-6 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-gold-400">
              {step.icon}
            </span>
            <div>
              <p className="text-sm font-semibold text-ink-950">
                <span className="mr-1.5 text-ink-300">{index + 1}.</span>
                {step.title}
              </p>
              <p className="text-xs text-ink-500">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
