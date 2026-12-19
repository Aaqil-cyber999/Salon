import { useMemo, useState } from "react";
import {
  endOfLocalDayUtc,
  isActiveStatus,
  startOfLocalDayUtc,
  type BookingStatus,
  type BookingView,
} from "@barberbook/shared";
import { useAdminBookings } from "../../lib/dashboard";
import { useAdminBookingStatus } from "../../lib/booking-actions";
import { addDays, formatDate, localDateOf, relativeDay } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BookingCard, BookingSheet } from "../../components/booking-sheet";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Select,
  SkeletonList,
} from "../../components/ui";
import { CalendarIcon, ListIcon } from "../../components/icons";

const rangeOptions = [
  { value: "upcoming", label: "Next 30 days" },
  { value: "today", label: "Today" },
  { value: "past", label: "Past 7 days" },
] as const;

type Range = (typeof rangeOptions)[number]["value"];

const statusOptions: Array<{ value: "" | BookingStatus; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "arrived", label: "Arrived" },
  { value: "in_progress", label: "In chair" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
  { value: "no_show", label: "No-show" },
];

export default function AdminBookingsPage() {
  const [range, setRange] = useState<Range>("upcoming");
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [selected, setSelected] = useState<BookingView | null>(null);
  const statusMutation = useAdminBookingStatus();

  const now = new Date();
  const todayDate = localDateOf(now);
  const tomorrowDate = localDateOf(addDays(now, 1));

  const window = useMemo(() => {
    if (range === "today") {
      /* Today's view also previews tomorrow's appointments, highlighted. */
      return { fromDate: todayDate, toDate: tomorrowDate };
    }
    if (range === "past") {
      return { fromDate: localDateOf(addDays(new Date(), -7)), toDate: todayDate };
    }
    return { fromDate: todayDate, toDate: localDateOf(addDays(new Date(), 30)) };
  }, [range, todayDate, tomorrowDate]);

  const bookings = useAdminBookings({
    from: startOfLocalDayUtc(window.fromDate).toISOString(),
    to: endOfLocalDayUtc(window.toDate).toISOString(),
    status: status || undefined,
    limit: 200,
  });

  const { activeGroups, finishedGroups } = useMemo(() => {
    const rows = bookings.data?.bookings ?? [];
    const groupByDay = (list: BookingView[]) => {
      const groups = new Map<string, BookingView[]>();
      for (const booking of list) {
        const day = localDateOf(booking.startsAt);
        const bucket = groups.get(day) ?? [];
        bucket.push(booking);
        groups.set(day, bucket);
      }
      return [...groups.entries()];
    };
    if (range === "upcoming") {
      const byStart = (a: BookingView, b: BookingView) =>
        new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      const active = rows
        .filter((booking) => isActiveStatus(booking.status))
        .sort(byStart);
      const finished = rows
        .filter((booking) => !isActiveStatus(booking.status))
        .sort(byStart);
      return {
        activeGroups: groupByDay(active),
        finishedGroups: groupByDay(finished),
      };
    }
    const ordered =
      range === "past"
        ? [...rows].sort(
            (a, b) =>
              new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
          )
        : rows;
    return {
      activeGroups: groupByDay(ordered),
      finishedGroups: [] as Array<[string, BookingView[]]>,
    };
  }, [bookings.data, range]);

  const renderGroup = (day: string, rows: BookingView[], finished = false) => {
    const isTomorrow = range === "today" && day === tomorrowDate;
    return (
      <section
        key={day}
        className={
          isTomorrow
            ? "rounded-2xl border border-gold-400/50 bg-gold-400/[0.06] p-3"
            : undefined
        }
      >
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-lg",
                isTomorrow
                  ? "bg-gold-400/20 text-gold-600"
                  : finished
                    ? "bg-ink-100 text-ink-400"
                    : "accent-soft accent-text",
              )}
            >
              <CalendarIcon size={14} />
            </span>
            <h2
              className={cn(
                "text-sm font-semibold",
                isTomorrow
                  ? "text-gold-600"
                  : finished
                    ? "text-ink-500"
                    : "text-ink-950",
              )}
            >
              {isTomorrow ? "For tomorrow" : relativeDay(rows[0].startsAt)}
            </h2>
            {isTomorrow ? (
              <span className="rounded-full bg-gold-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-600 ring-1 ring-inset ring-gold-400/40">
                {formatDate(rows[0].startsAt, {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })}
              </span>
            ) : null}
          </div>
          <span className="text-xs text-ink-400">{rows.length} booked</span>
        </div>
        <div className="space-y-2.5">
          {rows.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              timeZone={booking.shop.timezone}
              onOpen={() => setSelected(booking)}
              onQuickAction={(to) =>
                statusMutation.mutate({ id: booking.id, to })
              }
              busy={
                statusMutation.isPending &&
                statusMutation.variables?.id === booking.id
              }
              showShop
              highlight={isTomorrow}
              tag={isTomorrow ? "For tomorrow" : undefined}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Appointments"
        description="Every booking across the platform, scoped by shop and barber."
      />

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="inline-flex rounded-xl border border-ink-200 bg-paper p-1">
          {rangeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setRange(option.value)}
              className={cn(
                "flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition duration-150 active:scale-[0.97]",
                range === option.value
                  ? "bg-ink-950 text-paper shadow-sm"
                  : "text-ink-500 hover:text-ink-900",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <Select
          value={status}
          onChange={(event) =>
            setStatus(event.target.value as "" | BookingStatus)
          }
          aria-label="Status"
        >
          {statusOptions.map((option) => (
            <option key={option.value || "all"} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      {bookings.isLoading ? (
        <SkeletonList rows={6} />
      ) : bookings.isError ? (
        <ErrorState
          message="Could not load appointments."
          onRetry={() => void bookings.refetch()}
        />
      ) : activeGroups.length === 0 && finishedGroups.length === 0 ? (
        <EmptyState
          icon={<ListIcon size={22} />}
          title="No appointments in this range"
          description="Try a different date range or status."
        />
      ) : (
        <div key={`${range}-${status || "all"}`} className="animate-fade-up space-y-6">
          {activeGroups.map(([day, rows]) => renderGroup(day, rows))}
          {finishedGroups.length > 0 ? (
            <div className="space-y-4 border-t border-ink-100 pt-4">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Finished
                </h2>
                <span className="text-xs text-ink-400">
                  · Completed, cancelled and no-show
                </span>
              </div>
              {finishedGroups.map(([day, rows]) => renderGroup(day, rows, true))}
            </div>
          ) : null}
        </div>
      )}

      <BookingSheet
        shopId={selected?.shop.id ?? ""}
        booking={selected}
        timeZone={selected?.shop.timezone ?? "Asia/Colombo"}
        onClose={() => setSelected(null)}
        admin
      />
    </div>
  );
}
