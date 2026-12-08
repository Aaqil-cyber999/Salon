import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { api, ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import { formatDuration, formatMoney, formatTime, mapsLink, minutesToTime, upcomingDates, whatsappLink } from "../../lib/format";
import type {
  AvailabilityDaysResponse,
  AvailabilityResponse,
  BookingCreateResponse,
  PublicShopResponse,
} from "../../types";
import { Logo, ShopMark } from "../../components/brand";
import { DateStrip, TimeSlotGrid } from "../../components/booking-controls";
import { Turnstile } from "../../components/Turnstile";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from "../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  ScissorsIcon,
  WhatsAppIcon,
} from "../../components/icons";

const detailsSchema = z.object({
  customerName: z.string().trim().min(2, "Enter your name.").max(80),
  customerPhone: z
    .string()
    .trim()
    .refine((value) => normalizeSriLankanPhone(value) !== null, "Enter a valid Sri Lankan phone number."),
  customerNote: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
  consent: z.literal(true, {
    errorMap: () => ({ message: "Please agree to the booking terms." }),
  }),
});

type DetailsForm = z.infer<typeof detailsSchema>;
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function ShopPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>();
  const [turnstileKey, setTurnstileKey] = useState(0);
  const idempotencyKey = useRef(crypto.randomUUID());

  const shopQuery = useQuery({
    queryKey: ["public-shop", slug],
    queryFn: () => api.get<PublicShopResponse>(`/public/shops/${slug}`),
    enabled: Boolean(slug),
  });

  const shop = shopQuery.data?.shop;
  const service = shop?.services.find((entry) => entry.id === serviceId) ?? null;
  const dates = useMemo(() => upcomingDates(14), []);

  useEffect(() => {
    if (!shop) return;
    if (!serviceId && shop.services[0]) setServiceId(shop.services[0].id);
  }, [shop, serviceId]);

  useEffect(() => {
    if (!service || !staffId) return;
    if (!service.staffIds.includes(staffId)) setStaffId(null);
  }, [service, staffId]);

  const months = useMemo(
    () => [...new Set(dates.map((entry) => entry.slice(0, 7)))],
    [dates],
  );

  const daysQuery = useQuery({
    queryKey: ["public-days", slug, serviceId, staffId, months.join(",")],
    queryFn: async () => {
      const responses = await Promise.all(
        months.map((month) => {
          const params = new URLSearchParams({ serviceId: serviceId ?? "", month });
          if (staffId) params.set("staffId", staffId);
          return api.get<AvailabilityDaysResponse>(
            `/public/shops/${slug}/availability/days?${params.toString()}`,
          );
        }),
      );
      return new Set(responses.flatMap((response) => response.dates));
    },
    enabled: Boolean(slug && serviceId) && step === 2,
    staleTime: 20_000,
  });

  const available = daysQuery.data;

  useEffect(() => {
    if (!available) return;
    const first = dates.find((entry) => available.has(entry));
    if (!date || !available.has(date)) {
      setDate(first ?? dates[0] ?? "");
      setSlot(null);
    }
  }, [available, date, dates]);

  const slotsQuery = useQuery({
    queryKey: ["public-slots", slug, serviceId, staffId, date],
    queryFn: () => {
      const params = new URLSearchParams({ serviceId: serviceId ?? "", date });
      if (staffId) params.set("staffId", staffId);
      return api.get<AvailabilityResponse>(
        `/public/shops/${slug}/availability?${params.toString()}`,
      );
    },
    enabled: Boolean(slug && serviceId && date) && step === 2,
    staleTime: 10_000,
    placeholderData: (previous) => previous,
  });

  const form = useForm<DetailsForm>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { customerName: "", customerPhone: "", customerNote: "", consent: false as true },
  });

  const create = useMutation({
    mutationFn: (values: DetailsForm) => {
      if (!serviceId || !slot) throw new Error("Choose a service and time first.");
      return api.post<BookingCreateResponse>(
        `/public/shops/${slug}/bookings`,
        {
          serviceId,
          staffId,
          startsAt: slot,
          customerName: values.customerName,
          customerPhone: values.customerPhone,
          customerNote: values.customerNote || undefined,
          turnstileToken,
        },
        { idempotencyKey: idempotencyKey.current },
      );
    },
    onSuccess: (response) => {
      if (response.manageToken) {
        navigate(`/b/${response.manageToken}`, { state: { fresh: true } });
      } else {
        navigate(`/find-booking?reference=${encodeURIComponent(response.reference)}`);
      }
    },
    onError: (error) => {
      const apiError = error instanceof ApiError ? error : null;
      toast.push({
        tone: "error",
        title: "We could not confirm that booking",
        description: apiError?.message ?? "Please try again.",
      });
      if (apiError?.code === "slot_unavailable") {
        setStep(2);
        setSlot(null);
        void queryClient.invalidateQueries({ queryKey: ["public-slots"] });
        void queryClient.invalidateQueries({ queryKey: ["public-days"] });
      }
      if (apiError?.code === "turnstile_failed") setTurnstileKey((key) => key + 1);
    },
  });

  function scrollToBook() {
    document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseService(nextServiceId: string) {
    setServiceId(nextServiceId);
    setStep(1);
    if (service && service.id !== nextServiceId) {
      setSlot(null);
      setDate("");
    }
    scrollToBook();
  }

  function nextFromStepOne() {
    if (!serviceId) {
      toast.push({ tone: "error", title: "Pick a service first." });
      return;
    }
    setStep(2);
    setSlot(null);
  }

  function nextFromStepTwo() {
    if (!slot) {
      toast.push({ tone: "error", title: "Pick a time first." });
      return;
    }
    setStep(3);
  }

  if (shopQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-10">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-10 w-2/3" />
        <SkeletonList />
      </div>
    );
  }

  if (shopQuery.isError || !shop) {
    const message =
      shopQuery.error instanceof ApiError
        ? shopQuery.error.message
        : "We could not load this shop.";
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <ErrorState
          message={message}
          onRetry={() => void shopQuery.refetch()}
        />
        <p className="mt-6 text-center text-sm text-ink-500">
          <Link to="/" className="font-semibold text-ink-900 underline underline-offset-4">
            Go to the BarberBook home page
          </Link>
        </p>
      </div>
    );
  }

  const suspended = shop.status !== "active";
  const address = [shop.addressLine, shop.city].filter(Boolean).join(", ");
  const todayName = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: shop.timezone,
  }).format(new Date());
  const todayWeekday = weekdays.indexOf(todayName) + 1;
  const todayHours = shop.workingHours.filter(
    (hours) => hours.weekday === todayWeekday,
  );
  const todayHoursLabel = todayHours.length
    ? todayHours
        .map(
          (hours) =>
            `${minutesToTime(hours.startMinute)}–${minutesToTime(hours.endMinute)}`,
        )
        .join(", ")
    : shop.workingHours.length
      ? "Closed today"
      : "Hours not listed";
  const anyBarbers = shop.services.find((entry) => entry.id === serviceId)?.staffIds ?? [];
  const selectableStaff = shop.staff.filter(
    (barber) => anyBarbers.length === 0 || anyBarbers.includes(barber.id),
  );

  return (
    <div style={accentVars(shop.accentColor)} className="min-h-screen pb-28 lg:pb-10">
      <header className="border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <Link
            to="/find-booking"
            className="text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            Find my booking
          </Link>
        </div>
      </header>

      {suspended ? (
        <div className="mx-auto mt-4 max-w-5xl px-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            This shop is not taking online bookings right now. You can still call
            them directly.
          </div>
        </div>
      ) : null}

      <main className="mx-auto max-w-5xl px-4">
        <section className="relative mt-5 overflow-hidden rounded-3xl bg-ink-950 p-6 text-paper shadow-lift sm:p-9">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--accent)" }}
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={64} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold sm:text-3xl">{shop.name}</h1>
                  {shop.status === "active" ? (
                    <Badge tone="success">Book online</Badge>
                  ) : null}
                </div>
                {shop.description ? (
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-paper/70">
                    {shop.description}
                  </p>
                ) : null}
                {address ? (
                  <a
                    href={mapsLink(address)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm text-paper/75 hover:text-paper"
                  >
                    <MapPinIcon size={15} />
                    {address}
                  </a>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {shop.phone ? (
                <a
                  href={`tel:${shop.phone.replace(/\s/g, "")}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-paper/10 px-3.5 text-sm font-medium text-paper transition hover:bg-paper/20"
                >
                  <PhoneIcon size={16} /> Call
                </a>
              ) : null}
              {shop.whatsappNumber ? (
                <a
                  href={whatsappLink(shop.whatsappNumber, `Hi ${shop.name}, I would like to book an appointment.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-paper/10 px-3.5 text-sm font-medium text-paper transition hover:bg-paper/20"
                >
                  <WhatsAppIcon size={16} /> WhatsApp
                </a>
              ) : null}
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-paper/60">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon size={14} /> Today · {todayHoursLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarIcon size={14} /> Book up to {shop.maxAdvanceDays} days ahead
            </span>
            <span className="inline-flex items-center gap-1.5">
              <WalletNote /> Pay at the shop · {shop.currency}
            </span>
          </div>
        </section>

        <section className="mt-5">
          <Card className="p-5">
            <h2 className="font-semibold text-ink-950">Opening hours</h2>
            <ul className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {weekdays.map((weekday, index) => {
                const hours = shop.workingHours.filter(
                  (entry) => entry.weekday === index + 1,
                );
                const label = hours.length
                  ? hours
                      .map(
                        (entry) =>
                          `${minutesToTime(entry.startMinute)}–${minutesToTime(entry.endMinute)}`,
                      )
                      .join(", ")
                  : shop.workingHours.length
                    ? "Closed"
                    : "Not listed";
                return (
                  <li
                    key={weekday}
                    className="flex items-center justify-between gap-3 text-ink-600"
                  >
                    <span>{weekday}</span>
                    <span className="font-medium text-ink-900">{label}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>

        <section className="mt-8">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-ink-950">Services</h2>
              <p className="mt-0.5 text-sm text-ink-500">
                Choose a service to see live availability.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={scrollToBook}>
              <CalendarIcon size={15} /> Book now
            </Button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {shop.services.map((entry) => (
              <Card
                key={entry.id}
                className={
                  entry.id === serviceId
                    ? "border-brand-300 ring-1 ring-brand-200"
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-950">{entry.name}</p>
                    {entry.description ? (
                      <p className="mt-1 text-sm leading-relaxed text-ink-500">
                        {entry.description}
                      </p>
                    ) : null}
                    <p className="mt-2 flex items-center gap-2 text-xs text-ink-500">
                      <ClockIcon size={13} /> {formatDuration(entry.durationMinutes)}
                      <span className="text-ink-300">•</span>
                      <span className="font-semibold text-ink-800">
                        {formatMoney(entry.totalCents, shop.currency)}
                      </span>
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => chooseService(entry.id)}>
                    Select
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section id="book" className="mt-10 scroll-mt-4">
          <Card className="overflow-hidden">
            <div className="border-b border-ink-100 bg-ink-50/60 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink-950">
                    Book an appointment
                  </h2>
                  <p className="text-sm text-ink-500">Takes about a minute.</p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3].map((entry) => (
                    <span
                      key={entry}
                      className={
                        entry === step
                          ? "h-2 w-7 rounded-full accent-bg"
                          : entry < step
                            ? "h-2 w-2 rounded-full bg-brand-300"
                            : "h-2 w-2 rounded-full bg-ink-200"
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {step === 1 ? (
                <div className="space-y-5">
                  <div>
                    <p className="text-sm font-semibold text-ink-900">1. Pick a service</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {shop.services.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            setServiceId(entry.id);
                            setSlot(null);
                          }}
                          className={
                            entry.id === serviceId
                              ? "flex items-center justify-between rounded-xl border border-brand-400 bg-brand-50/50 px-3.5 py-3 text-left"
                              : "flex items-center justify-between rounded-xl border border-ink-200 bg-paper px-3.5 py-3 text-left transition hover:border-ink-300"
                          }
                        >
                          <span>
                            <span className="block text-sm font-medium text-ink-900">
                              {entry.name}
                            </span>
                            <span className="mt-0.5 block text-xs text-ink-500">
                              {formatDuration(entry.durationMinutes)} ·{" "}
                              {formatMoney(entry.totalCents, shop.currency)}
                            </span>
                          </span>
                          {entry.id === serviceId ? (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full accent-bg">
                              <CheckIcon size={13} />
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-ink-900">
                      2. Choose a barber <span className="font-normal text-ink-400">(optional)</span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setStaffId(null)}
                        className={
                          staffId === null
                            ? "rounded-xl border border-brand-400 bg-brand-50/50 px-3 py-2.5 text-sm font-medium"
                            : "rounded-xl border border-ink-200 bg-paper px-3 py-2.5 text-sm transition hover:border-ink-300"
                        }
                      >
                        Any barber
                      </button>
                      {selectableStaff.map((barber) => (
                        <button
                          key={barber.id}
                          type="button"
                          onClick={() => {
                            setStaffId(barber.id);
                            setSlot(null);
                          }}
                          className={
                            staffId === barber.id
                              ? "truncate rounded-xl border border-brand-400 bg-brand-50/50 px-3 py-2.5 text-sm font-medium"
                              : "truncate rounded-xl border border-ink-200 bg-paper px-3 py-2.5 text-sm transition hover:border-ink-300"
                          }
                        >
                          {barber.displayName}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button variant="accent" onClick={nextFromStepOne} disabled={!serviceId}>
                      Choose a time <ChevronRightIcon size={16} />
                    </Button>
                  </div>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink-900">Pick a day</p>
                      <p className="text-xs text-ink-500">
                        Next 14 days · {service?.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-sm font-medium text-ink-500 hover:text-ink-900"
                    >
                      Change service
                    </button>
                  </div>

                  {daysQuery.isLoading ? (
                    <div className="flex gap-2 overflow-hidden">
                      {Array.from({ length: 6 }).map((_, index) => (
                        <Skeleton key={index} className="h-[72px] w-[68px] shrink-0" />
                      ))}
                    </div>
                  ) : (
                    <DateStrip
                      dates={dates}
                      selected={date}
                      onSelect={(next) => {
                        setDate(next);
                        setSlot(null);
                      }}
                      available={available}
                      loading={daysQuery.isFetching}
                    />
                  )}

                  <div>
                    <p className="text-sm font-semibold text-ink-900">Pick a time</p>
                    <div className="mt-2">
                      {slotsQuery.isLoading ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {Array.from({ length: 8 }).map((_, index) => (
                            <Skeleton key={index} className="h-11" />
                          ))}
                        </div>
                      ) : slotsQuery.isError ? (
                        <ErrorState
                          message={
                            slotsQuery.error instanceof ApiError
                              ? slotsQuery.error.message
                              : "Could not load times."
                          }
                          onRetry={() => void slotsQuery.refetch()}
                        />
                      ) : slotsQuery.data?.slots.length ? (
                        <TimeSlotGrid
                          slots={slotsQuery.data.slots}
                          selected={slot}
                          onSelect={setSlot}
                          timeZone={shop.timezone}
                        />
                      ) : (
                        <EmptyState
                          icon={<CalendarIcon size={22} />}
                          title={available?.size ? "No times left on this day" : "Closed or fully booked"}
                          description={
                            available?.size
                              ? "Try the next highlighted date in the strip above."
                              : "There are no open days in the next two weeks. Call the shop if you need a special arrangement."
                          }
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <Button variant="ghost" onClick={() => setStep(1)}>
                      <ChevronLeftIcon size={16} /> Back
                    </Button>
                    <Button variant="accent" onClick={nextFromStepTwo} disabled={!slot}>
                      Your details <ChevronRightIcon size={16} />
                    </Button>
                  </div>
                </div>
              ) : null}

              {step === 3 && service && slot ? (
                <form
                  className="space-y-5"
                  onSubmit={form.handleSubmit((values) => create.mutate(values))}
                >
                  <div className="rounded-xl accent-soft p-3.5 text-sm">
                    <p className="font-semibold text-ink-900">
                      {service.name}
                      <span className="font-normal text-ink-500"> · {formatDuration(service.durationMinutes)}</span>
                    </p>
                    <p className="mt-1 text-ink-700">
                      {new Date(slot).toLocaleDateString("en-LK", {
                        timeZone: shop.timezone,
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}{" "}
                      at {formatTime(slot, shop.timezone)}
                      {staffId
                        ? ` with ${shop.staff.find((barber) => barber.id === staffId)?.displayName}`
                        : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="mt-1.5 text-xs font-semibold accent-text underline underline-offset-2"
                    >
                      Change time
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Your name" error={form.formState.errors.customerName?.message} required>
                      <Input
                        autoComplete="name"
                        placeholder="Amara Fernando"
                        {...form.register("customerName")}
                      />
                    </Field>
                    <Field
                      label="Phone number"
                      hint="Sri Lankan mobile"
                      error={form.formState.errors.customerPhone?.message}
                      required
                    >
                      <Input
                        autoComplete="tel"
                        inputMode="tel"
                        placeholder="077 123 4567"
                        {...form.register("customerPhone")}
                      />
                    </Field>
                  </div>

                  <Field label="Note for the barber" hint="Optional" error={form.formState.errors.customerNote?.message}>
                    <Textarea rows={2} placeholder="Anything we should know?" {...form.register("customerNote")} />
                  </Field>

                  <div className="rounded-xl border border-ink-200 p-4">
                    <div className="flex items-center justify-between text-sm text-ink-600">
                      <span>{service.name}</span>
                      <span className="tabular-nums">{formatMoney(service.priceCents, shop.currency)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-sm text-ink-600">
                      <span>Appointment fee</span>
                      <span className="tabular-nums">
                        {service.appointmentFeeCents === 0
                          ? "Free"
                          : formatMoney(service.appointmentFeeCents, shop.currency)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3 text-base font-semibold text-ink-950">
                      <span>Pay at the shop</span>
                      <span className="tabular-nums">{formatMoney(service.totalCents, shop.currency)}</span>
                    </div>
                    {shop.feePolicyText ? (
                      <p className="mt-2 text-xs leading-relaxed text-ink-500">{shop.feePolicyText}</p>
                    ) : null}
                  </div>

                  <Turnstile onToken={setTurnstileToken} resetKey={turnstileKey} />

                  <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-600">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-ink-300 accent-brand-600"
                      {...form.register("consent")}
                    />
                    <span>
                      I agree to the shop&apos;s booking and cancellation rules.
                      {shop.allowCustomerCancel
                        ? ` I can cancel online up to ${formatDuration(shop.cancelCutoffMinutes)} before my appointment.`
                        : " Online cancellation is not available; call the shop instead."}
                    </span>
                  </label>
                  {form.formState.errors.consent ? (
                    <p className="text-xs text-danger-500">
                      {form.formState.errors.consent.message}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-between gap-3">
                    <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                      <ChevronLeftIcon size={16} /> Back
                    </Button>
                    <Button type="submit" variant="accent" loading={create.isPending}>
                      {create.isPending ? "Confirming" : "Confirm booking"}{" "}
                      {create.isPending ? null : <CheckIcon size={16} />}
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          </Card>
        </section>

        <footer className="mt-10 pb-4 text-center text-xs text-ink-400">
          Powered by{" "}
          <Link to="/" className="font-semibold text-ink-600">
            BarberBook
          </Link>{" "}
          · Made for Sri Lankan barbershops
        </footer>
      </main>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-100 bg-paper/95 px-4 pt-3 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-900">
              {service ? service.name : "Choose a service"}
            </p>
            <p className="text-xs text-ink-500">
              {service ? formatMoney(service.totalCents, shop.currency) : `${shop.services.length} services`}
            </p>
          </div>
          <Button variant="accent" onClick={scrollToBook} disabled={suspended}>
            <CalendarIcon size={16} /> Book appointment
          </Button>
        </div>
      </div>
    </div>
  );
}

function SkeletonList() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-20 w-full rounded-2xl" />
      ))}
    </div>
  );
}

function WalletNote() {
  return <ScissorsIcon size={14} />;
}

function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
