import { useDeferredValue, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Logo, ShopMark } from "../../components/brand";
import { Button, Card, ErrorState, Input, Skeleton } from "../../components/ui";
import { api } from "../../lib/api";
import type { ShopDirectoryResponse } from "../../types";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  QrIcon,
  ScissorsIcon,
  ShareIcon,
  SparkleIcon,
  WhatsAppIcon,
} from "../../components/icons";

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

export default function HomePage() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState("");
  const [shopSearch, setShopSearch] = useState("");
  const deferredShopSearch = useDeferredValue(shopSearch);

  const directoryQuery = useQuery({
    queryKey: ["public-shop-directory", deferredShopSearch.trim()],
    queryFn: () => {
      const params = new URLSearchParams();
      if (deferredShopSearch.trim()) params.set("q", deferredShopSearch.trim());
      const query = params.toString();
      return api.get<ShopDirectoryResponse>(
        `/public/shops${query ? `?${query}` : ""}`,
      );
    },
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  function openShop(event: React.FormEvent) {
    event.preventDefault();
    const clean = slug
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+\//, "")
      .replace(/^shop\//, "")
      .replace(/^s\//, "")
      .replace(/\/+$/, "");
    if (clean) navigate(`/shop/${clean}`);
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <Logo />
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              to="/find-booking"
              className="text-sm font-medium text-ink-600 hover:text-ink-950"
            >
              Find a booking
            </Link>
            <Link
              to="/login"
              className="text-sm font-medium text-ink-600 hover:text-ink-950"
            >
              Shop sign in
            </Link>
            <Link
              to="/signup"
              className="hidden rounded-xl bg-ink-950 px-3.5 py-2 text-sm font-medium text-paper hover:bg-ink-800 sm:inline-flex"
            >
              Start free
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100">
              <SparkleIcon size={14} /> Made for Sri Lankan barbershops
            </div>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.08] text-ink-950 sm:text-5xl lg:text-6xl">
              Look sharp.
              <br />
              Book in{" "}
              <span className="relative inline-block">
                seconds
                <span className="absolute inset-x-0 -bottom-1 h-2 rounded-full bg-gold-400/40" />
              </span>
              .
            </h1>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-ink-500 sm:text-base">
              A calm booking page for your shop and a dashboard that keeps the
              queue moving. Live availability, walk-ins, WhatsApp-ready links
              and LKR prices — without online payments.
            </p>

            <form onSubmit={openShop} className="mt-7 max-w-md">
              <label
                htmlFor="shop-link"
                className="text-xs font-semibold uppercase tracking-wide text-ink-400"
              >
                Open a shop&apos;s booking page
              </label>
              <div className="mt-1.5 flex gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-400">
                    /shop/
                  </span>
                  <Input
                    id="shop-link"
                    className="pl-9"
                    placeholder="your-shop"
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    autoCapitalize="none"
                    autoCorrect="off"
                  />
                </div>
                <Button type="submit" variant="primary">
                  Open
                </Button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon size={13} /> No customer app
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon size={13} /> Pay at the shop
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon size={13} /> Free to try
              </span>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -right-6 -top-6 h-40 w-40 rounded-full bg-gold-400/20 blur-3xl" />
            <div className="absolute -bottom-8 -left-6 h-48 w-48 rounded-full bg-brand-400/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-5 text-paper shadow-lift sm:p-7">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-paper/10 text-gold-400">
                    <ScissorsIcon size={20} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Ceylon Fade Studio</p>
                    <p className="text-xs text-paper/50">Colombo 05 · Open today</p>
                  </div>
                </div>
                <span className="rounded-full bg-brand-400/20 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-200">
                  Demo
                </span>
              </div>

              <div className="mt-5 rounded-2xl bg-paper p-4 text-ink-950">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Today · available
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {["9:30 am", "10:15 am", "11:00 am", "1:30 pm", "2:15 pm", "4:45 pm"].map(
                    (time, index) => (
                      <span
                        key={time}
                        className={
                          index === 1
                            ? "rounded-lg bg-brand-600 py-2 text-center text-xs font-semibold text-white"
                            : "rounded-lg bg-ink-50 py-2 text-center text-xs font-semibold text-ink-700"
                        }
                      >
                        {time}
                      </span>
                    ),
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink-100 pt-3">
                  <div>
                    <p className="text-sm font-semibold">Skin fade</p>
                    <p className="text-xs text-ink-500">30 min · LKR 2,500</p>
                  </div>
                  <span className="inline-flex h-9 items-center rounded-lg bg-ink-950 px-3 text-xs font-semibold text-paper">
                    Book
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-paper/50">
                <span className="inline-flex items-center gap-1.5">
                  <MapPinIcon size={13} /> Colombo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <WhatsAppIcon size={13} /> WhatsApp reminders
                </span>
              </div>
            </div>

            <div className="mx-auto mt-4 w-fit rounded-2xl border border-ink-100 bg-paper px-4 py-2.5 text-sm shadow-card">
              <span className="font-semibold text-ink-900">Try the demo:</span>{" "}
              <Link
                to="/shop/ceylon-fade"
                className="font-medium text-brand-700 underline underline-offset-4"
              >
                /shop/ceylon-fade
              </Link>
            </div>
          </div>
        </section>

        <section className="border-y border-ink-100 bg-paper/60">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">
                  Find a barbershop
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-ink-950 sm:text-3xl">
                  Book with a local shop.
                </h2>
              </div>
              <div className="w-full sm:max-w-sm">
                <label htmlFor="shop-search" className="sr-only">
                  Search shops by name or city
                </label>
                <Input
                  id="shop-search"
                  placeholder="Search by shop name or city"
                  value={shopSearch}
                  onChange={(event) => setShopSearch(event.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>

            {directoryQuery.isLoading ? (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Card key={index} className="flex gap-4 p-4">
                    <Skeleton className="h-14 w-14 rounded-2xl" />
                    <div className="flex-1 space-y-2 py-1">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-1/2" />
                      <Skeleton className="h-3 w-5/6" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : directoryQuery.isError ? (
              <div className="mt-6">
                <ErrorState
                  message="We could not load shops right now."
                  onRetry={() => void directoryQuery.refetch()}
                />
              </div>
            ) : directoryQuery.data?.shops.length ? (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {directoryQuery.data.shops.map((shop) => (
                  <Link key={shop.id} to={`/shop/${shop.slug}`} className="group">
                    <Card className="flex h-full gap-4 p-4 transition group-hover:-translate-y-0.5 group-hover:shadow-lift">
                      <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={56} />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-ink-950">{shop.name}</h3>
                        <p className="mt-1 flex items-center gap-1 text-xs text-ink-500">
                          <MapPinIcon size={13} />
                          {[shop.addressLine, shop.city].filter(Boolean).join(", ") ||
                            "Location not listed"}
                        </p>
                        {shop.description ? (
                          <p className="mt-2 line-clamp-2 text-sm text-ink-500">
                            {shop.description}
                          </p>
                        ) : null}
                        <span className="mt-3 inline-flex text-sm font-semibold text-brand-700">
                          View shop
                        </span>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-6 rounded-2xl border border-dashed border-ink-200 p-6 text-center text-sm text-ink-500">
                {shopSearch.trim()
                  ? "No shops matched your search. Try another name or city."
                  : "No shops are listed yet. Check back soon."}
              </p>
            )}
          </div>
        </section>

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
                No hardware, no card reader and no per-shop deployment. Your
                shop gets its own page on the same platform.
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
                  Set up your services and hours, share one link, and let
                  BarberBook handle the back-and-forth.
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
      </main>

      <footer className="border-t border-ink-100 bg-paper/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="text-xs text-ink-400">
              Booking for Sri Lankan barbershops
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-500">
            <Link to="/find-booking" className="hover:text-ink-900">
              Find a booking
            </Link>
            <Link to="/login" className="hover:text-ink-900">
              Shop sign in
            </Link>
            <Link to="/signup" className="hover:text-ink-900">
              Start free
            </Link>
            <span className="inline-flex items-center gap-1.5 text-ink-400">
              <PhoneIcon size={13} /> Pay at the shop
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
