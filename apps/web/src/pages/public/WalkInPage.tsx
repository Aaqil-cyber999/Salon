import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../lib/api";
import { accentVars } from "../../lib/theme";
import { publicApi } from "../../lib/public-api";
import { formatTime, localDateOf } from "../../lib/format";
import { Logo, ShopMark } from "../../components/brand";
import { BackLink } from "../../components/back-link";
import { LanguageSwitcher } from "../../components/language-switcher";
import { useI18n } from "../../lib/i18n";
import {
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  Skeleton,
  buttonClasses,
} from "../../components/ui";
import {
  WALKIN_FINISHED_STATUSES,
  pruneWalkInTickets,
  readWalkInTicketInfo,
  readWalkInTokens,
  removeWalkInTicket,
  saveWalkInTicketInfo,
  writeWalkInTokens,
} from "../../lib/walkin-tickets";
import { queuePollMs, useQueueRealtime } from "../../lib/queue-realtime";
import { BarberAvatar } from "./shop/BarberAvatar";
import {
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  PlusIcon,
  ScissorsIcon,
  UsersIcon,
} from "../../components/icons";

type WalkInStatusData = Awaited<ReturnType<typeof publicApi.getWalkInStatus>>;

function hasAnyActiveToken(slug: string): boolean {
  const stored = readWalkInTokens(slug);
  if (stored.length === 0) return false;
  const info = readWalkInTicketInfo(slug);
  return stored.some((token) => {
    const status = info[token]?.status;
    return !status || !WALKIN_FINISHED_STATUSES.has(status);
  });
}

export default function WalkInPage() {
  const { slug = "" } = useParams();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [tokens, setTokens] = useState<string[]>(() => readWalkInTokens(slug));
  const [showJoin, setShowJoin] = useState(() => !hasAnyActiveToken(slug));
  const [showHistory, setShowHistory] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [staffId, setStaffId] = useState<string | null>(null);
  const lastSavedRef = useRef<Record<string, string>>({});

  useEffect(() => {
    const stored = readWalkInTokens(slug);
    setTokens(stored);
    setShowJoin(!hasAnyActiveToken(slug));
    setShowHistory(false);
    lastSavedRef.current = {};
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
    refetchInterval: queuePollMs,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  });

  /* Yesterday's tickets can never become active again; drop them before
   * their cards mount a poller. The shop timezone is known once it loads. */
  useEffect(() => {
    const shop = shopQuery.data?.shop;
    if (!shop) return;
    setTokens(pruneWalkInTickets(slug, localDateOf(new Date(), shop.timezone)));
  }, [shopQuery.data?.shop, slug]);

  useQueueRealtime(shopQuery.data?.shop?.id, true, () => {
    void queueQuery.refetch();
    void queryClient.invalidateQueries({
      queryKey: ["public-walkin-status", slug],
    });
  });

  const join = useMutation({
    mutationFn: () =>
      publicApi.joinWalkIn(
        slug,
        {
          customerName: name,
          customerPhone: phone,
          staffId,
        },
        crypto.randomUUID(),
      ),
    onSuccess: (result) => {
      const next = [
        ...new Set([...readWalkInTokens(slug), result.statusToken]),
      ].slice(-6);
      writeWalkInTokens(slug, next);
      /* Remember the barber on this device so the live queue can focus on
       * them without re-checking every ticket over the network. */
      const timeZone = shopQuery.data?.shop.timezone;
      if (timeZone) {
        saveWalkInTicketInfo(slug, result.statusToken, {
          joinedDate: localDateOf(result.queue.joinedAt, timeZone),
          staffId: result.queue.staffId ?? null,
          staffName: result.queue.staffName ?? null,
          status: result.queue.status,
          checkedAt: Date.now(),
        });
      }
      setTokens(next);
      setShowJoin(false);
      setName("");
      setPhone("");
      setStaffId(null);
    },
  });

  /* A deleted ticket must not keep the page stuck on a broken card. */
  const removeToken = (token: string) => {
    removeWalkInTicket(slug, token);
    setTokens((current) => current.filter((value) => value !== token));
  };

  const ticketQueries = useQueries({
    queries: tokens.map((token) => ({
      queryKey: ["public-walkin-status", slug, token],
      queryFn: () => publicApi.getWalkInStatus(token),
      /* A finished ticket never changes again, so stop polling it. */
      refetchInterval: (query: { state: { data?: WalkInStatusData } }) => {
        const current = query.state.data?.status;
        return current && WALKIN_FINISHED_STATUSES.has(current)
          ? false
          : queuePollMs;
      },
      refetchOnWindowFocus: true,
      retry: false,
      enabled: Boolean(slug),
    })),
  });

  useEffect(() => {
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      const query = ticketQueries[index];
      if (!query) continue;

      if (
        query.isError &&
        query.error instanceof ApiError &&
        query.error.status === 404
      ) {
        removeToken(token);
        continue;
      }

      const status = query.data;
      if (!status) continue;
      const timeZone = status.shop.timezone;
      const joinedDate = localDateOf(status.joinedAt, timeZone);
      if (joinedDate < localDateOf(new Date(), timeZone)) {
        removeToken(token);
        continue;
      }

      const fingerprint = `${status.status}:${status.staffId ?? ""}`;
      if (lastSavedRef.current[token] !== fingerprint) {
        lastSavedRef.current[token] = fingerprint;
        saveWalkInTicketInfo(slug, token, {
          joinedDate,
          staffId: status.staffId ?? null,
          staffName: status.staffName ?? null,
          status: status.status,
          checkedAt: Date.now(),
        });
      }
    }
  }, [tokens, ticketQueries, slug]);

  const cachedInfo = readWalkInTicketInfo(slug);
  const ticketEntries = tokens.map((token, index) => {
    const query = ticketQueries[index];
    const currentStatus = query?.data?.status ?? cachedInfo[token]?.status;
    return {
      token,
      query,
      finished: Boolean(currentStatus && WALKIN_FINISHED_STATUSES.has(currentStatus)),
    };
  });
  const activeEntries = ticketEntries.filter((entry) => !entry.finished);
  const historyEntries = ticketEntries.filter((entry) => entry.finished);

  useEffect(() => {
    if (activeEntries.length === 0) setShowJoin(true);
  }, [activeEntries.length]);

  const shop = shopQuery.data?.shop;
  const queue = queueQuery.data;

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
            {t("Go to the bookbarber.lk home page")}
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
        <div className="mx-auto flex max-w-3xl items-center gap-1 px-4 py-3">
          <BackLink />
          <Logo to="/" />
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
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

          <div className="relative mt-5 grid grid-cols-2 gap-2 text-center">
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
          </div>
        </section>

        {activeEntries.length > 0 ? (
          <div className="mt-4 space-y-3">
            {activeEntries.map(({ token, query }) => (
              <TicketCard
                key={token}
                shopSlug={shop.slug}
                status={query?.data}
                isLoading={Boolean(query?.isLoading)}
                isError={Boolean(query?.isError)}
                onRefresh={() => void query?.refetch()}
              />
            ))}
          </div>
        ) : null}

        {showJoin ? (
          walkInsOff ? (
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
                  if (join.isPending) return;
                  join.mutate();
                }}
              >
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

                {shop.staff.length > 1 ? (
                  <div>
                    <p className="text-sm font-semibold text-ink-900">
                      {t("Choose a barber")}{" "}
                      <span className="font-normal text-ink-400">
                        {t("(optional)")}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {t(
                        "Your place in the queue follows the barber you pick.",
                      )}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setStaffId(null)}
                        className={
                          staffId === null
                            ? "flex flex-col items-center gap-2 rounded-xl border border-brand-400 bg-brand-50/50 px-2 py-3 active:scale-[0.97] motion-reduce:active:scale-100"
                            : "flex flex-col items-center gap-2 rounded-xl border border-ink-200 bg-paper px-2 py-3 transition hover:border-ink-300 active:scale-[0.97] motion-reduce:active:scale-100"
                        }
                      >
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink-100 text-ink-500">
                          <ScissorsIcon size={22} />
                        </span>
                        <span className="text-sm font-medium">
                          {t("Any barber")}
                        </span>
                      </button>
                      {shop.staff.map((barber, index) => {
                        const selected = staffId === barber.id;
                        return (
                          <button
                            key={barber.id}
                            type="button"
                            onClick={() => setStaffId(barber.id)}
                            className={
                              selected
                                ? "flex flex-col items-center gap-2 rounded-xl border border-brand-400 bg-brand-50/50 px-2 py-3 active:scale-[0.97] motion-reduce:active:scale-100"
                                : "flex flex-col items-center gap-2 rounded-xl border border-ink-200 bg-paper px-2 py-3 transition hover:border-ink-300 active:scale-[0.97] motion-reduce:active:scale-100"
                            }
                          >
                            <span className="relative">
                              <BarberAvatar
                                barber={barber}
                                index={index}
                                size={56}
                              />
                              {selected ? (
                                <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full accent-bg ring-2 ring-paper">
                                  <CheckIcon size={12} />
                                </span>
                              ) : null}
                            </span>
                            <span className="w-full truncate text-center text-sm font-medium">
                              {barber.displayName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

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
                  disabled={name.trim().length < 2 || phone.trim().length < 7}
                >
                  {t("Get my queue ticket")}
                </Button>
              </form>
            </Card>
          )
        ) : !walkInsOff && activeEntries.length > 0 ? (
          <Button
            variant="secondary"
            className="mt-4 w-full"
            onClick={() => setShowJoin(true)}
          >
            <PlusIcon size={16} /> {t("Add a token")}
          </Button>
        ) : null}

        {historyEntries.length > 0 ? (
          <section className="mt-6">
            <button
              type="button"
              onClick={() => setShowHistory((open) => !open)}
              className="flex w-full items-center justify-between rounded-2xl border border-ink-200 bg-paper px-4 py-3 text-sm font-semibold text-ink-800 transition hover:border-ink-300"
            >
              <span className="inline-flex items-center gap-2">
                <ClockIcon size={16} className="text-ink-500" />
                {t("History")}
                <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600">
                  {historyEntries.length}
                </span>
              </span>
              <ChevronDownIcon
                size={16}
                className={`text-ink-500 transition-transform ${showHistory ? "rotate-180" : ""}`}
              />
            </button>
            {showHistory ? (
              <div className="mt-3 space-y-3">
                {historyEntries.map(({ token, query }) => (
                  <TicketCard
                    key={token}
                    shopSlug={shop.slug}
                    status={query?.data}
                    isLoading={Boolean(query?.isLoading)}
                    isError={Boolean(query?.isError)}
                    onRefresh={() => void query?.refetch()}
                    hideBookAnother
                  />
                ))}
              </div>
            ) : null}
          </section>
        ) : null}
      </main>
    </div>
  );
}

function TicketCard({
  shopSlug,
  status,
  isLoading,
  isError,
  onRefresh,
  hideBookAnother = false,
}: {
  shopSlug: string;
  status: WalkInStatusData | undefined;
  isLoading: boolean;
  isError: boolean;
  onRefresh: () => void;
  hideBookAnother?: boolean;
}) {
  const { t } = useI18n();

  if (isLoading) {
    return (
      <Card className="space-y-3 p-5">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-16 w-40" />
        <Skeleton className="h-4 w-56" />
      </Card>
    );
  }

  if (isError || !status) {
    return (
      <Card className="p-5">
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
    <Card className="p-5 sm:p-6">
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

      {!active && !hideBookAnother ? (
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
