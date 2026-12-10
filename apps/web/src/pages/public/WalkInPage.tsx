import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import { publicApi } from "../../lib/public-api";
import { formatDuration, formatMoney, formatTime } from "../../lib/format";
import { Logo, ShopMark } from "../../components/brand";
import { LanguageSwitcher } from "../../components/language-switcher";
import { useI18n } from "../../lib/i18n";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  Select,
  Skeleton,
  buttonClasses,
} from "../../components/ui";
import {
  CheckIcon,
  ClockIcon,
  ScissorsIcon,
  UsersIcon,
} from "../../components/icons";

const storageKey = (slug: string) => `bb-walkin:${slug}`;

function readToken(slug: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(slug));
  } catch {
    return null;
  }
}

function writeToken(slug: string, token: string | null) {
  try {
    if (token) window.localStorage.setItem(storageKey(slug), token);
    else window.localStorage.removeItem(storageKey(slug));
  } catch {
    /* Private mode may block storage; the ticket still works in this tab. */
  }
}

export default function WalkInPage() {
  const { slug = "" } = useParams();
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(() => readToken(slug));
  const [serviceId, setServiceId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    setToken(readToken(slug));
  }, [slug]);

  const shopQuery = useQuery({
    queryKey: ["public-shop", slug],
    queryFn: () => publicApi.getShop(slug),
    enabled: Boolean(slug),
  });

  const queueQuery = useQuery({
    queryKey: ["public-queue", slug],
    queryFn: () => publicApi.getQueue(slug),
    enabled: Boolean(slug),
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  });

  const statusQuery = useQuery({
    queryKey: ["public-walkin-status", slug, token],
    queryFn: () => publicApi.getWalkInStatus(token as string),
    enabled: Boolean(token),
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  /* A stale ticket from another browser/shop must not trap the customer. */
  useEffect(() => {
    if (!statusQuery.isError) return;
    if (statusQuery.error instanceof ApiError && statusQuery.error.status === 404) {
      writeToken(slug, null);
      setToken(null);
    }
  }, [statusQuery.isError, statusQuery.error, slug]);

  const join = useMutation({
    mutationFn: () =>
      publicApi.joinWalkIn(
        slug,
        {
          serviceId,
          customerName: name,
          customerPhone: phone,
        },
        crypto.randomUUID(),
      ),
    onSuccess: (result) => {
      writeToken(slug, result.statusToken);
      setToken(result.statusToken);
      setServiceId("");
      setName("");
      setPhone("");
    },
  });

  const shop = shopQuery.data?.shop;
  const queue = queueQuery.data;
  const status = statusQuery.data;

  if (shopQuery.isLoading) {
    return (
      <div className="min-h-screen" aria-hidden="true">
        <div className="safe-top border-b border-ink-100 bg-paper/80">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
        <div className="mx-auto max-w-3xl space-y-4 px-4 py-6">
          <Skeleton className="h-28 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (shopQuery.isError || !shop) {
    const message =
      shopQuery.error instanceof ApiError
        ? shopQuery.error.message
        : t("We could not load this shop.");
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <ErrorState message={message} onRetry={() => void shopQuery.refetch()} />
        <p className="mt-6 text-center text-sm text-ink-500">
          <Link to="/" className="font-semibold text-ink-900 underline underline-offset-4">
            {t("Go to the BookBarber home page")}
          </Link>
        </p>
      </div>
    );
  }

  const suspended = shop.status !== "active";
  const walkInsOff = suspended || queue?.allowWalkIns === false;

  return (
    <div
      style={accentVars(shop.accentColor)}
      className="bb-page-enter min-h-screen pb-10"
    >
      <header className="safe-top border-b border-ink-100 bg-paper/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Logo to="/" />
          <div className="flex items-center gap-1 sm:gap-2">
            <LanguageSwitcher compact />
            <Link
              to={`/shop/${shop.slug}`}
              className="text-xs font-medium text-ink-600 hover:text-ink-950 sm:text-sm"
            >
              {t("View shop")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4">
        <section className="theme-light relative mt-5 overflow-hidden rounded-3xl bg-ink-950 p-6 text-paper shadow-lift sm:p-8">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--accent)" }}
          />
          <div className="relative flex items-start gap-4">
            <ShopMark name={shop.name} logoUrl={shop.logoUrl} size={56} />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-paper/60">
                {t("Walk-in queue")}
              </p>
              <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
                {shop.name}
              </h1>
              <p className="mt-1 text-sm text-paper/70">
                {[shop.addressLine, shop.city].filter(Boolean).join(", ") ||
                  t("Join today's queue from your phone.")}
              </p>
            </div>
          </div>

          <div className="relative mt-5 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-paper/10 px-2 py-3">
              <ScissorsIcon size={16} className="mx-auto text-paper/70" />
              <p className="mt-1 text-lg font-semibold">{queue?.inChair ?? "—"}</p>
              <p className="text-[10px] uppercase tracking-wide text-paper/60">
                {t("In chair")}
              </p>
            </div>
            <div className="rounded-2xl bg-paper/10 px-2 py-3">
              <UsersIcon size={16} className="mx-auto text-paper/70" />
              <p className="mt-1 text-lg font-semibold">
                {queue?.walkInsWaiting ?? "—"}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-paper/60">
                {t("Waiting")}
              </p>
            </div>
            <div className="rounded-2xl bg-paper/10 px-2 py-3">
              <ClockIcon size={16} className="mx-auto text-paper/70" />
              <p className="mt-1 text-lg font-semibold">
                {queue ? `${queue.estimatedWaitMinutes}m` : "—"}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-paper/60">
                {t("Est. wait")}
              </p>
            </div>
          </div>
        </section>

        {token ? (
          <TicketCard
            shopSlug={shop.slug}
            status={status}
            loading={statusQuery.isLoading}
            isError={statusQuery.isError && !(statusQuery.error instanceof ApiError && statusQuery.error.status === 404)}
            onRefresh={() => void statusQuery.refetch()}
            refreshing={statusQuery.isFetching}
          />
        ) : walkInsOff ? (
          <Card className="mt-4 p-5">
            <h2 className="text-base font-semibold text-ink-950">
              {t("Walk-ins are closed right now")}
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              {suspended
                ? t("This shop is paused and is not taking queue tickets.")
                : t(
                    "The shop has turned off walk-ins for now. You can still book an appointment ahead.",
                  )}
            </p>
            <Link
              to={`/shop/${shop.slug}`}
              className={buttonClasses({ variant: "primary", className: "mt-4" })}
            >
              {t("Book an appointment")}
            </Link>
          </Card>
        ) : (
          <Card className="mt-4 p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink-950">
              {t("Join today's queue")}
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              {t(
                "We'll give you a ticket number. The shop serves walk-ins in arrival order, so keep this page open to follow your place.",
              )}
            </p>

            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!serviceId || join.isPending) return;
                join.mutate();
              }}
            >
              <Field label={t("Service")} required>
                <Select
                  value={serviceId}
                  onChange={(event) => setServiceId(event.target.value)}
                  required
                >
                  <option value="">{t("Choose a service")}</option>
                  {shop.services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} · {formatMoney(service.totalCents, shop.currency)} ·{" "}
                      {formatDuration(service.durationMinutes)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label={t("Your name")} required>
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={t("Name for the barber")}
                  autoComplete="name"
                  minLength={2}
                  maxLength={80}
                  required
                />
              </Field>

              <Field
                label={t("Phone number")}
                hint={t("So the shop can reach you")}
                required
              >
                <Input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="07X XXX XXXX"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                />
              </Field>

              {join.isError ? (
                <p className="rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700">
                  {join.error instanceof ApiError
                    ? join.error.message
                    : t("Could not join the queue. Please try again.")}
                </p>
              ) : null}

              <Button
                type="submit"
                variant="accent"
                className="w-full"
                loading={join.isPending}
                disabled={!serviceId || name.trim().length < 2 || phone.trim().length < 7}
              >
                {t("Get my queue ticket")}
              </Button>
            </form>
          </Card>
        )}
      </main>
    </div>
  );
}

function TicketCard({
  shopSlug,
  status,
  loading,
  isError,
  onRefresh,
  refreshing,
}: {
  shopSlug: string;
  status:
    | {
        token: string | null;
        status: string;
        position: number;
        estimatedWaitMinutes: number;
        serviceName: string;
        staffName: string | null;
        joinedAt: string;
        shop: { timezone: string };
        updatedAt: string;
      }
    | undefined;
  loading: boolean;
  isError: boolean;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { t } = useI18n();
  if (loading) {
    return (
      <Card className="mt-4 space-y-3 p-5">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-16 w-40" />
        <Skeleton className="h-4 w-56" />
      </Card>
    );
  }

  if (isError || !status) {
    return (
      <Card className="mt-4 p-5">
        <p className="text-sm text-ink-600">
          {t(
            "We could not refresh your ticket. Check your connection and try again.",
          )}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={onRefresh}>
          {t("Retry")}
        </Button>
      </Card>
    );
  }

  const active = status.status === "arrived" || status.status === "in_progress";
  const heading =
    status.status === "in_progress"
      ? t("You're in the chair")
      : status.status === "completed"
        ? t("All done — thanks for visiting")
        : status.status === "cancelled" || status.status === "no_show"
          ? t("This ticket is no longer active")
          : status.position <= 1
            ? t("You're next in line")
            : t("{count} ahead of you", { count: status.position - 1 });

  return (
    <Card className="mt-4 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-500">
            {t("Your queue ticket")}
          </p>
          <p className="mt-1 text-4xl font-semibold tracking-tight text-ink-950">
            {status.token ?? "—"}
          </p>
        </div>
        <span
          className={
            active
              ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
              : "inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-600"
          }
        >
          {active ? (
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
          ) : (
            <CheckIcon size={12} />
          )}
          {t(status.status.replace("_", " "))}
        </span>
      </div>

      <p className="mt-4 text-lg font-semibold text-ink-950">{heading}</p>

      {status.status === "arrived" ? (
        <p className="mt-1 text-sm text-ink-600">
          {t("Estimated wait")}{" "}
          <span className="font-semibold text-ink-900">
            {status.estimatedWaitMinutes <= 0
              ? t("under 5 minutes")
              : t("about {minutes} minutes", {
                  minutes: status.estimatedWaitMinutes,
                })}
          </span>
          . {t("The shop will call your name.")}
        </p>
      ) : null}

      <dl className="mt-4 grid gap-2 rounded-2xl border border-ink-100 bg-cream/50 p-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-500">{t("Service")}</dt>
          <dd className="text-right font-medium text-ink-900">
            {status.serviceName}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-500">{t("Barber")}</dt>
          <dd className="text-right font-medium text-ink-900">
            {status.staffName ?? t("Next available")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-500">{t("Joined")}</dt>
          <dd className="text-right font-medium text-ink-900">
            {formatTime(status.joinedAt, status.shop.timezone)}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[11px] text-ink-400">
          {t("Updated {time} · refreshes every 20s", {
            time: formatTime(status.updatedAt, status.shop.timezone),
          })}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={onRefresh}
          loading={refreshing}
        >
          {t("Refresh")}
        </Button>
      </div>

      {!active ? (
        <Link
          to={`/shop/${shopSlug}`}
          className={buttonClasses({
            variant: "primary",
            className: "mt-4 w-full",
          })}
        >
          {t("Book another visit")}
        </Link>
      ) : null}
    </Card>
  );
}
