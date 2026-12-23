import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { PublicShop } from "@barberbook/shared";
import { ApiError } from "../../../lib/api";
import { useI18n } from "../../../lib/i18n";
import { publicApi } from "../../../lib/public-api";
import { localDateOf } from "../../../lib/format";
import { readManageTokens } from "../../../lib/manage-tokens";
import {
  WALKIN_ACTIVE_STATUSES,
  readWalkInTicketInfo,
  readWalkInTokens,
  removeWalkInTicket,
  saveWalkInTicketInfo,
} from "../../../lib/walkin-tickets";
import { queuePollMs, useQueueRealtime } from "../../../lib/queue-realtime";
import { Button, Card, Sheet, Skeleton, buttonClasses } from "../../../components/ui";
import { ScissorsIcon, UsersIcon } from "../../../components/icons";

const QUEUE_STATUSES = new Set(["pending", "confirmed", "arrived", "in_progress"]);

/* A ticket confirmed within this window is trusted without another RPC. */
const TICKET_INFO_FRESH_MS = 10 * 60_000;

/** Find which barber this device's ticket or booking belongs to. */
async function findMyBarber(
  shop: PublicShop,
): Promise<{ id: string | null; name: string | null } | null> {
  const today = localDateOf(new Date(), shop.timezone);
  const tickets = [...readWalkInTokens(shop.slug)].reverse();
  const info = readWalkInTicketInfo(shop.slug);

  /* Fresh notes from the ticket page already answer the question. */
  for (const ticket of tickets) {
    const entry = info[ticket];
    if (
      entry &&
      entry.joinedDate === today &&
      entry.checkedAt !== undefined &&
      Date.now() - entry.checkedAt < TICKET_INFO_FRESH_MS &&
      entry.status &&
      WALKIN_ACTIVE_STATUSES.has(entry.status)
    ) {
      return { id: entry.staffId, name: entry.staffName };
    }
  }

  /* Otherwise check every stored ticket at once, and forget dead ones. */
  const results = await Promise.allSettled(
    tickets.map((ticket) => publicApi.getWalkInStatus(ticket)),
  );
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    const ticket = tickets[index];
    if (result.status === "rejected") {
      if (result.reason instanceof ApiError && result.reason.status === 404) {
        removeWalkInTicket(shop.slug, ticket);
      }
      continue;
    }
    const status = result.value;
    const joinedDate = localDateOf(status.joinedAt, shop.timezone);
    if (joinedDate < today) {
      removeWalkInTicket(shop.slug, ticket);
      continue;
    }
    saveWalkInTicketInfo(shop.slug, ticket, {
      joinedDate,
      staffId: status.staffId ?? null,
      staffName: status.staffName ?? null,
      status: status.status,
      checkedAt: Date.now(),
    });
    if (WALKIN_ACTIVE_STATUSES.has(status.status)) {
      return { id: status.staffId ?? null, name: status.staffName ?? null };
    }
  }

  const manage = await Promise.allSettled(
    readManageTokens(shop.slug).map((token) => publicApi.getBooking(token)),
  );
  for (const result of manage) {
    if (result.status !== "fulfilled") continue;
    const booking = result.value.booking;
    if (
      QUEUE_STATUSES.has(booking.status) &&
      localDateOf(booking.startsAt, booking.shop.timezone) === today
    ) {
      return { id: booking.staffId ?? null, name: booking.staffName ?? null };
    }
  }
  return null;
}

/** The public Live sheet polls a privacy-safe aggregate RPC. No names or
 * phone numbers ever leave the database. */
export function LiveQueue({ shop }: { shop: PublicShop }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const queue = useQuery({
    queryKey: ["public-queue", shop.slug],
    queryFn: () => publicApi.getQueue(shop.slug),
    enabled: open,
    refetchInterval: open ? queuePollMs : false,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  });

  /* Recognise this device's own active ticket or booking so the view can
   * focus on that barber; without one, everyone's queue is shown. */
  const mine = useQuery({
    queryKey: ["live-my-barber", shop.slug],
    enabled: open,
    refetchInterval: open ? queuePollMs : false,
    staleTime: 10_000,
    queryFn: () => findMyBarber(shop),
  });

  useQueueRealtime(shop.id, open, () => {
    void queue.refetch();
    void mine.refetch();
  });

  const data = queue.data;
  const myBarber = useMemo(() => {
    const info = mine.data;
    if (!info || !data) return null;
    return (
      (info.id ? data.barbers.find((barber) => barber.id === info.id) : null) ??
      (info.name ? data.barbers.find((barber) => barber.name === info.name) : null) ??
      null
    );
  }, [mine.data, data]);
  const barbers =
    myBarber && !showAll ? [myBarber] : (data?.barbers ?? []);
  const focused = Boolean(myBarber) && !showAll;

  const openSheet = () => {
    setShowAll(false);
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        className="flex w-full items-center justify-between gap-4 rounded-2xl border-2 border-emerald-500/50 bg-emerald-500/10 px-5 py-4 text-left shadow-sm transition hover:border-emerald-500 hover:bg-emerald-500/15 active:scale-[0.99] motion-reduce:active:scale-100"
      >
        <span className="flex min-w-0 items-center gap-3.5">
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
          </span>
          <span className="min-w-0">
            <span className="block text-base font-semibold text-ink-950">
              {t("Live queue")}
            </span>
            <span className="block text-xs text-ink-600">
              {t("See who is in the chair and waiting right now")}
            </span>
          </span>
        </span>
        <span className="shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm">
          {t("Open")}
        </span>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t("Live queue")}
        description={shop.name}
        variant="dialog"
        size="sm"
      >
        {queue.isLoading || mine.isLoading ? (
          <div className="space-y-3" aria-hidden="true">
            <Skeleton className="h-20 w-full rounded-2xl" />
            <Skeleton className="h-20 w-full rounded-2xl" />
          </div>
        ) : queue.isError ? (
          <Card className="p-4 text-sm text-ink-600">
            <p>{t("We could not load the queue right now.")}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => void queue.refetch()}
            >
              {t("Try again")}
            </Button>
          </Card>
        ) : data ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-ink-100 bg-cream/60 p-4">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">
                  <ScissorsIcon size={14} /> {t("In the chair")}
                </span>
                <p className="mt-1 text-3xl font-semibold text-ink-950">
                  {data.inChair}
                </p>
              </div>
              <div className="rounded-2xl border border-ink-100 bg-cream/60 p-4">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">
                  <UsersIcon size={14} /> {t("Waiting")}
                </span>
                <p className="mt-1 text-3xl font-semibold text-ink-950">
                  {data.walkInsWaiting}
                </p>
              </div>
            </div>

            {barbers.length > 0 ? (
              <div className="rounded-2xl border border-ink-100 bg-cream/60 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-500">
                    {focused ? t("Your barber") : t("Barbers on duty")}
                  </p>
                  {focused ? (
                    <button
                      type="button"
                      onClick={() => setShowAll(true)}
                      className="text-xs font-medium text-ink-600 underline underline-offset-2 hover:text-ink-950"
                    >
                      {t("Show all barbers")}
                    </button>
                  ) : null}
                </div>
                <ul className="mt-1 divide-y divide-ink-100">
                  {barbers.map((barber) => (
                    <li
                      key={barber.id}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <span className="truncate font-medium text-ink-900">
                        {barber.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={
                            barber.inChair > 0
                              ? "rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"
                              : "rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"
                          }
                        >
                          {barber.inChair > 0
                            ? t("In the chair")
                            : t("Available")}
                        </span>
                        {barber.waiting > 0 ? (
                          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600">
                            {t("{count} waiting", { count: barber.waiting })}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!data.isOpen ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {t(
                  "The shop is closed right now. You can still join the queue for today if walk-ins are on.",
                )}
              </p>
            ) : null}

            {data.allowWalkIns ? (
              <Link
                to={`/walkin/${shop.slug}`}
                onClick={() => setOpen(false)}
                className={buttonClasses({
                  variant: "accent",
                  className: "w-full",
                })}
              >
                {t("Join the queue")}
              </Link>
            ) : (
              <p className="rounded-xl border border-ink-100 bg-ink-50 px-3 py-2 text-xs text-ink-600">
                {t(
                  "Walk-ins are turned off for this shop. Book an appointment instead.",
                )}
              </p>
            )}
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
