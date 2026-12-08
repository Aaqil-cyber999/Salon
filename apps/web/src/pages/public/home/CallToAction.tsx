import { Link } from "react-router-dom";
import { Button } from "../../../components/ui";

export function CallToAction() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16">
      <div className="overflow-hidden rounded-3xl bg-brand-700 px-6 py-10 text-paper sm:px-10 sm:py-12">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-200">
              Your shop, your link
            </p>
            <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">
              Ready when your next customer is.
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-brand-100">
              Set up your services and hours, share one link, and let BarberBook
              handle the back-and-forth.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link to="/signup">
              <Button variant="gold">Create your shop</Button>
            </Link>
            <Link to="/login">
              <Button variant="secondary">Sign in</Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
