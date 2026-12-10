import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  localDayDiff,
  type BookingStatus,
  type BookingView,
} from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import { useBookings, useShopHome, useStaff } from "../../lib/dashboard";
import { useBookingStatus } from "../../lib/booking-actions";
import { addDays, localDateOf, relativeDay } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BookingCard, BookingSheet } from "../../components/booking-sheet";
import { useAddChooser } from "../../components/add-booking-chooser";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  Select,
  SkeletonList,
} from "../../components/ui";
import { CalendarIcon, ListIcon, PlusIcon } from "../../components/icons";

const rangeOptions = [
  { value: "7", label: "Next 7 days" },
  { value: "14", label: "Next 14 days" },
  { value: "30", label: "Next 30 days" },
];

const statusOptions: Array<{ value: "" | BookingStatus; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "arrived", label: "Arrived" },
  { value: "in_progress", label: "In chair" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No-show" },
];

export default function UpcomingPage() {
  const shopId = useActiveShopId();
  const [searchParams, setSearchParams] = useSearchParams();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const statusMutation = useBookingStatus(shopId);
  const { open: openAddChooser } = useAddChooser();
  const [days, setDays] = useState("14");
  const [status, setStatus] = useState<"" | BookingStatus>("");
  const [staffFilter, setStaffFilter] = useState("");
  const [selected, setSelected] = useState<BookingView | null>(null);

  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const isOwner = home.data?.membership.role === "owner";
  const today = localDateOf(new Date(), timeZone);

  /* Adding an appointment sends the user here with ?date=YYYY-MM-DD. Widen
   * the range (never narrow it) so the booking they just created is visible
   * even when it is further ahead than the default 14 days. */
  const focusDate = searchParams.get("date");
  const focusDays =
    focusDate && /^\d{4}-\d{2}-\d{2}$/.test(focusDate) && focusDate >= today
      ? localDayDiff(today, focusDate) + 1
      : 0;
  const effectiveDays = Math.max(Number(days), focusDays);
  const dayOptions = [...rangeOptions];
  if (!dayOptions.some((option) => option.value === String(effectiveDays))) {
    dayOptions.push({
      value: String(effectiveDays),
      label: `Next ${effectiveDays} days`,
    });
  }
  dayOptions.sort((a, b) => Number(a.value) - Number(b.value));

  const from = today;
  const to = localDateOf(addDays(new Date(), effectiveDays), timeZone);

  const clearFocusDate = () => {
    if (!focusDate) return;
    const next = new URLSearchParams(searchParams);
    next.delete("date");
    setSearchParams(next, { replace: true });
  };

  const query = useBookings(shopId, {
    from,
    to,
    status: status || undefined,
    staffId: staffFilter || undefined,
    limit: 200,
  });

  const groupList = useMemo(() => {
    const bookings = query.data?.bookings ?? [];
    const groups = new Map<string, BookingView[]>();
    for (const booking of bookings) {
      const day = localDateOf(booking.startsAt, timeZone);
      const list = groups.get(day) ?? [];
      list.push(booking);
      groups.set(day, list);
    }
    return [...groups.entries()];
  }, [query.data, timeZone]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Upcoming"
        description="Everything on the books, day by day."
        action={
          <Button variant="accent" size="sm" onClick={openAddChooser}>
            <PlusIcon size={16} /> Add
          </Button>
        }
      />

      <div className="grid gap-2 sm:grid-cols-3">
        <Select
          value={String(effectiveDays)}
          onChange={(event) => {
            setDays(event.target.value);
            clearFocusDate();
          }}
          aria-label="Date range"
        >
          {dayOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Select
          value={status}
          onChange={(event) => setStatus(event.target.value as "" | BookingStatus)}
          aria-label="Status"
        >
          {statusOptions.map((option) => (
            <option key={option.value || "all"} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        {isOwner && (staff.data?.staff.length ?? 0) > 1 ? (
          <Select
            value={staffFilter}
            onChange={(event) => setStaffFilter(event.target.value)}
            aria-label="Barber"
          >
            <option value="">All barbers</option>
            {staff.data?.staff.map((barber) => (
              <option key={barber.id} value={barber.id}>
                {barber.displayName}
              </option>
            ))}
          </Select>
        ) : null}
      </div>

      {query.isLoading ? (
        <SkeletonList rows={5} />
      ) : query.isError ? (
        <ErrorState
          message="Could not load upcoming bookings."
          onRetry={() => void query.refetch()}
        />
      ) : groupList.length === 0 ? (
        <EmptyState
          icon={<ListIcon size={22} />}
          title="Nothing booked in this range"
          description="Try a wider date range or a different status. New online bookings appear here instantly."
        />
      ) : (
        <div className="space-y-6">
          {groupList.map(([day, bookings]) => (
            <section key={day}>
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg accent-soft accent-text">
                    <CalendarIcon size={14} />
                  </span>
                  <h2 className="text-sm font-semibold text-ink-950">
                    {relativeDay(bookings[0].startsAt, timeZone)}
                  </h2>
                </div>
                <span className="text-xs text-ink-400">{bookings.length} booked</span>
              </div>
              <div className={cn("space-y-2.5")}>
                {bookings.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    timeZone={timeZone}
                    onOpen={() => setSelected(booking)}
                    onQuickAction={(to) =>
                      statusMutation.mutate({ id: booking.id, to })
                    }
                    busy={
                      statusMutation.isPending &&
                      statusMutation.variables?.id === booking.id
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <BookingSheet
        shopId={shopId}
        booking={selected}
        timeZone={timeZone}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
