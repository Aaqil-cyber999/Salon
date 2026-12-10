import { Link } from "react-router-dom";
import { Logo } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { Button, Card } from "../../components/ui";
import { ScissorsIcon } from "../../components/icons";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-1 px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <BackLink />
        <Logo />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md p-7 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-100 text-ink-500">
            <ScissorsIcon size={26} />
          </span>
          <p className="mt-4 text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
            404
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-ink-950">
            That page got a trim
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-500">
            The link is broken, or the page has moved. Try the home page, or
            find a booking if you are a customer.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/">
              <Button variant="primary" className="w-full sm:w-auto">
                Home page
              </Button>
            </Link>
            <Link to="/find-booking">
              <Button variant="secondary" className="w-full sm:w-auto">
                Find a booking
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
