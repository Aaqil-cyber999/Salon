import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { BookingView } from "@barberbook/shared";
import { useActiveShopId } from "../../lib/shop";
import {
  useShopHome,
  useStaff,
  useTodayBookings,
} from "../../lib/dashboard";
import { useBookingStatus } from "../../lib/booking-actions";
import { localDateOf } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BookingCard, BookingSheet } from "../../components/booking-sheet";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonList,
} from "../../components/ui";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  ScissorsIcon,
} from "../../components/icons";

export default function TodayPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const today = useTodayBookings(shopId);
  const statusMutation = useBookingStatus(shopId);
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [staffFilter, setStaffFilter] = useState<string | null>(null);

  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const isOwner = home.data?.membership.role === "owner";
  const todayLabel = new Date().toLocaleDateString("en-LK", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const bookings = useMemo(() => {
    const list = today.data?.bookings ?? [];
    return staffFilter
      ? list.filter((booking) => booking.staffId === staffFilter)
      : list;
  }, [today.data, staffFilter]);

  const activeQueue = bookings.filter(
    (booking) =>
      booking.status === "pending" ||
      booking.status === "confirmed" ||
      booking.status === "arrived" ||
      booking.status === "in_progress",
  );
  const finished = bookings.filter(
    (booking) =>
      booking.status === "completed" ||
      booking.status === "cancelled" ||
      booking.status === "rejected" ||
      booking.status === "no_show",
  );
  const pendingCount = bookings.filter((booking) => booking.status === "pending").length;
  const revenue = bookings
    .filter((booking) => booking.status === "completed")
    .reduce((total, booking) => total + booking.totalCents, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Today"
        description={`${todayLabel} · ${home.data?.shop.name ?? "Your shop"}`}
        action={
          <Link to="/dashboard/add">
            <Button variant="accent" size="sm">
              <PlusIcon size={16} /> Add walk-in
            </Button>
          </Link>
        }
      />

      {home.data?.shop.status === "suspended" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This shop is paused. The public page is not accepting bookings until
          the platform admin reactivates it.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="In the book" value={String(activeQueue.length)} icon={<CalendarIcon size={15} />} />
        <MiniStat label="Waiting" value={String(pendingCount)} icon={<ClockIcon size={15} />} tone="warning" />
        <MiniStat label="Done" value={String(bookings.filter((b) => b.status === "completed").length)} icon={<CheckIcon size={15} />} tone="success" />
        <MiniStat
          label="Completed value"
          value={`LKR ${Math.round(revenue / 100).toLocaleString("en-LK")}`}
          icon={<ScissorsIcon size={15} />}
        />
      </div>

      {isOwner && (staff.data?.staff.length ?? 0) > 1 ? (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          <FilterChip active={staffFilter === null} onClick={() => setStaffFilter(null)}>
            Everyone
          </FilterChip>
          {staff.data?.staff.map((barber) => (
            <FilterChip
              key={barber.id}
              active={staffFilter === barber.id}
              onClick={() => setStaffFilter(barber.id)}
            >
              {barber.displayName}
            </FilterChip>
          ))}
        </div>
      ) : null}

      {today.isLoading ? (
        <SkeletonList rows={4} />
      ) : today.isError ? (
        <ErrorState
          message="Could not load today's bookings."
          onRetry={() => void today.refetch()}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon size={22} />}
          title="No bookings yet today"
          description="When a customer books online, they will appear here. You can also add a walk-in."
          action={
            <Link to="/dashboard/add">
              <Button variant="accent" size="sm">
                <PlusIcon size={15} /> Add a walk-in
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          <section>
            <div className="mb-2 flex items-end justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                Queue
              </h2>
              <span className="text-xs text-ink-400">
                {localDateOf(new Date(), timeZone)}
              </span>
            </div>
            {activeQueue.length === 0 ? (
              <Card className="p-4 text-sm text-ink-500">
                The queue is clear. Finished bookings are below.
              </Card>
            ) : (
              <div className="space-y-2.5">
                {activeQueue.map((booking) => (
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
            )}
          </section>

          {finished.length > 0 ? (
            <section>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-500">
                Finished
              </h2>
              <div className="space-y-2">
                {finished.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    timeZone={timeZone}
                    onOpen={() => setSelected(booking)}
                  />
                ))}
              </div>
            </section>
          ) : null}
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

function MiniStat({
  label,
  value,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone?: "neutral" | "warning" | "success";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-3",
        tone === "warning"
          ? "border-amber-200 bg-amber-50/60"
          : tone === "success"
            ? "border-brand-200 bg-brand-50/60"
            : "border-ink-100 bg-paper",
      )}
    >
      <div className="flex items-center justify-between text-ink-400">
        <p className="text-[10px] font-semibold uppercase tracking-wide">{label}</p>
        {icon}
      </div>
      <p className="mt-1.5 truncate text-xl font-semibold tabular-nums text-ink-950">
        {value}
      </p>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition",
        active
          ? "border-transparent accent-bg"
          : "border-ink-200 bg-paper text-ink-600 hover:border-ink-300",
      )}
    >
      {children}
    </button>
  );
}
