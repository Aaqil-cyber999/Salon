import { Link } from "react-router-dom";
import { Button, Card } from "../../../components/ui";

const steps = [
  {
    title: "Set up your shop",
    body: "Add services, prices and the barbers in your chairs. Import your usual hours in a couple of taps.",
  },
  {
    title: "Share your link",
    body: "Customers pick a service, barber and time. You get the booking instantly, or approve it first.",
  },
  {
    title: "Run the day",
    body: "See who is next, mark arrivals, and keep every barber's column clean. Pay at the shop, as usual.",
  },
];

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            How it works
          </p>
          <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
            From first sign-up to first booking, today.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-500">
            No hardware, no card reader and no per-shop deployment. Your shop
            gets its own page on the same platform.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/signup">
              <Button variant="accent">Start free</Button>
            </Link>
            <Link to="/find-booking">
              <Button variant="secondary">Find my booking</Button>
            </Link>
          </div>
        </div>
        <div className="space-y-3">
          {steps.map((step, index) => (
            <Card key={step.title} className="flex gap-4 p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-950 text-sm font-semibold text-gold-400">
                {index + 1}
              </span>
              <div>
                <h3 className="font-semibold text-ink-950">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-500">
                  {step.body}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
