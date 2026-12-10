import { useMemo, useState } from "react";
import {
  endOfLocalDayUtc,
  startOfLocalDayUtc,
  type BookingStatus,
  type BookingView,
} from "@barberbook/shared";
import { useAdminBookings } from "../../lib/dashboard";
import { useAdminBookingStatus } from "../../lib/booking-actions";
import { addDays, localDateOf, relativeDay } from "../../lib/format";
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

  const window = useMemo(() => {
    const now = new Date();
    const today = localDateOf(now);
    if (range === "today") return { fromDate: today, toDate: today };
    if (range === "past") {
      return { fromDate: localDateOf(addDays(now, -7)), toDate: today };
    }
    return { fromDate: today, toDate: localDateOf(addDays(now, 30)) };
  }, [range]);

  const bookings = useAdminBookings({
    from: startOfLocalDayUtc(window.fromDate).toISOString(),
    to: endOfLocalDayUtc(window.toDate).toISOString(),
    status: status || undefined,
    limit: 200,
  });

  const groupList = useMemo(() => {
    const rows = bookings.data?.bookings ?? [];
    const ordered =
      range === "past"
        ? [...rows].sort(
            (a, b) =>
              new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
          )
        : rows;
    const groups = new Map<string, BookingView[]>();
    for (const booking of ordered) {
      const day = localDateOf(booking.startsAt);
      const list = groups.get(day) ?? [];
      list.push(booking);
      groups.set(day, list);
    }
    return [...groups.entries()];
  }, [bookings.data, range]);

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
      ) : groupList.length === 0 ? (
        <EmptyState
          icon={<ListIcon size={22} />}
          title="No appointments in this range"
          description="Try a different date range or status."
        />
      ) : (
        <div key={`${range}-${status || "all"}`} className="animate-fade-up space-y-6">
          {groupList.map(([day, rows]) => (
            <section key={day}>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg accent-soft accent-text">
                    <CalendarIcon size={14} />
                  </span>
                  <h2 className="text-sm font-semibold text-ink-950">
                    {relativeDay(rows[0].startsAt)}
                  </h2>
                </div>
                <span className="text-xs text-ink-400">
                  {rows.length} booked
                </span>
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
                  />
                ))}
              </div>
            </section>
          ))}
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
