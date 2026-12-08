import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Input } from "../../../components/ui";
import {
  CheckIcon,
  MapPinIcon,
  ScissorsIcon,
  SparkleIcon,
  WhatsAppIcon,
} from "../../../components/icons";

const quickSlots = ["9:30 am", "10:15 am", "11:00 am", "1:30 pm", "2:15 pm", "4:45 pm"];

export function HeroSection() {
  const navigate = useNavigate();
  const [slug, setSlug] = useState("");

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
          A calm booking page for your shop and a dashboard that keeps the queue
          moving. Live availability, walk-ins, WhatsApp-ready links and LKR
          prices — without online payments.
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

      <DemoPreview />
    </section>
  );
}

function DemoPreview() {
  return (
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
            {quickSlots.map((time, index) => (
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
            ))}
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
  );
}
