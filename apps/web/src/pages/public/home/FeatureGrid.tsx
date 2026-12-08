import { Card } from "../../../components/ui";
import {
  CalendarIcon,
  ClockIcon,
  QrIcon,
  ShareIcon,
} from "../../../components/icons";

const features = [
  {
    icon: <CalendarIcon size={20} />,
    title: "Real availability",
    body: "Customers only see times you can actually work. The database stops double bookings, even when two people tap at once.",
  },
  {
    icon: <ClockIcon size={20} />,
    title: "Today at a glance",
    body: "Confirm, check in and start cuts from your phone. Walk-ins get a chair without breaking the schedule.",
  },
  {
    icon: <ShareIcon size={20} />,
    title: "One link, everywhere",
    body: "Put your booking link in your Instagram bio or WhatsApp status. No app for customers to install.",
  },
  {
    icon: <QrIcon size={20} />,
    title: "Works on the counter",
    body: "Install the dashboard on your phone or tablet. It opens full-screen and remembers your shop.",
  },
];

export function FeatureGrid() {
  return (
    <section className="border-y border-ink-100 bg-paper/60">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            Less admin, more chairs
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
            Everything a small shop needs. Nothing it does not.
          </h2>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <Card key={feature.title} className="p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                {feature.icon}
              </span>
              <h3 className="mt-3 font-semibold text-ink-950">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">
                {feature.body}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
