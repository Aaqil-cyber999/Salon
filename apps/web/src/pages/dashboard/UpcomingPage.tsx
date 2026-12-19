import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  isActiveStatus,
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
import { CompleteBookingDialog } from "../../components/complete-booking-dialog";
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
  const [view, setView] = useState<"upcoming" | "completed" | "cancelled">(
    "upcoming",
  );
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [chargeTarget, setChargeTarget] = useState<BookingView | null>(null);

  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const isOwner = home.data?.membership.role === "owner";
  const today = localDateOf(new Date(), timeZone);
  const isHistory = view !== "upcoming";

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

  /* Completed/cancelled history looks back over the last 30 days; upcoming
   * uses the selected forward range. */
  const from = isHistory
    ? localDateOf(addDays(new Date(), -30), timeZone)
    : today;
  const to = isHistory
    ? localDateOf(addDays(new Date(), 1), timeZone)
    : localDateOf(addDays(new Date(), effectiveDays), timeZone);

  const statusFilter: BookingStatus | undefined =
    view === "completed"
      ? "completed"
      : view === "upcoming"
        ? status || undefined
        : undefined;

  const clearFocusDate = () => {
    if (!focusDate) return;
    const next = new URLSearchParams(searchParams);
    next.delete("date");
    setSearchParams(next, { replace: true });
  };

  const query = useBookings(shopId, {
    from,
    to,
    status: statusFilter,
    staffId: staffFilter || undefined,
    limit: 200,
    direction: isHistory ? "desc" : undefined,
  });

  const { activeGroups, finishedGroups } = useMemo(() => {
    let bookings = query.data?.bookings ?? [];
    if (view === "cancelled") {
      bookings = bookings.filter((booking) =>
        ["cancelled", "rejected", "no_show"].includes(booking.status),
      );
    }
    const groupByDay = (list: BookingView[]) => {
      const groups = new Map<string, BookingView[]>();
      for (const booking of list) {
        const day = localDateOf(booking.startsAt, timeZone);
        const bucket = groups.get(day) ?? [];
        bucket.push(booking);
        groups.set(day, bucket);
      }
      return [...groups.entries()];
    };
    if (isHistory) {
      const sorted = [...bookings].sort(
        (a, b) =>
          new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
      );
      return {
        activeGroups: groupByDay(sorted),
        finishedGroups: [] as Array<[string, BookingView[]]>,
      };
    }
    const byStart = (a: BookingView, b: BookingView) =>
      new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    const active = bookings
      .filter((booking) => isActiveStatus(booking.status))
      .sort(byStart);
    const finished = bookings
      .filter((booking) => !isActiveStatus(booking.status))
      .sort(byStart);
    return {
      activeGroups: groupByDay(active),
      finishedGroups: groupByDay(finished),
    };
  }, [query.data, timeZone, view, isHistory]);

  const renderGroup = (
    day: string,
    bookings: BookingView[],
    finished = false,
  ) => (
    <section key={day}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-lg",
              finished ? "bg-ink-100 text-ink-400" : "accent-soft accent-text",
            )}
          >
            <CalendarIcon size={14} />
          </span>
          <h2
            className={cn(
              "text-sm font-semibold",
              finished ? "text-ink-500" : "text-ink-950",
            )}
          >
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
              to === "completed"
                ? setChargeTarget(booking)
                : statusMutation.mutate({ id: booking.id, to })
            }
            busy={
              statusMutation.isPending &&
              statusMutation.variables?.id === booking.id
            }
          />
        ))}
      </div>
    </section>
  );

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

      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {(
          [
            { value: "upcoming", label: "Upcoming" },
            { value: "completed", label: "Completed" },
            { value: "cancelled", label: "Cancelled" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setView(tab.value);
              setStatus("");
              clearFocusDate();
            }}
            className={cn(
              "h-9 shrink-0 rounded-lg border px-3 text-sm font-medium transition duration-150 active:scale-[0.97]",
              view === tab.value
                ? "border-transparent accent-bg shadow-sm"
                : "border-ink-200 bg-paper text-ink-700 hover:border-ink-300",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={cn("grid gap-2", isHistory ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
        {!isHistory ? (
          <>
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
          </>
        ) : null}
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
      ) : activeGroups.length === 0 && finishedGroups.length === 0 ? (
        <EmptyState
          icon={<ListIcon size={22} />}
          title={
            view === "completed"
              ? "No completed bookings yet"
              : view === "cancelled"
                ? "No cancelled bookings"
                : "Nothing booked in this range"
          }
          description={
            isHistory
              ? "History covers the last 30 days. Pick a different tab or barber."
              : "Try a wider date range or a different status. New online bookings appear here instantly."
          }
        />
      ) : (
        <div
          key={`${view}-${effectiveDays}-${statusFilter ?? "all"}-${staffFilter}`}
          className="animate-fade-up space-y-6"
        >
          {activeGroups.map(([day, bookings]) => renderGroup(day, bookings))}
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
              {finishedGroups.map(([day, bookings]) =>
                renderGroup(day, bookings, true),
              )}
            </div>
          ) : null}
        </div>
      )}

      <BookingSheet
        shopId={shopId}
        booking={selected}
        timeZone={timeZone}
        onClose={() => setSelected(null)}
        canReassign={isOwner}
      />

      {chargeTarget ? (
        <CompleteBookingDialog
          customerName={chargeTarget.customerName}
          serviceName={chargeTarget.serviceName}
          currency={chargeTarget.shop.currency}
          totalCents={chargeTarget.totalCents}
          pending={
            statusMutation.isPending &&
            statusMutation.variables?.id === chargeTarget.id
          }
          onClose={() => setChargeTarget(null)}
          onConfirm={({ chargeCents, tipCents, paymentMethod }) =>
            statusMutation.mutate(
              {
                id: chargeTarget.id,
                to: "completed",
                chargeCents,
                tipCents,
                paymentMethod,
              },
              { onSuccess: () => setChargeTarget(null) },
            )
          }
        />
      ) : null}
    </div>
  );
}
