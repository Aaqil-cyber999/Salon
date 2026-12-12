import { useMemo, useState } from "react";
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
import { CompleteBookingDialog } from "../../components/complete-booking-dialog";
import { useAddChooser } from "../../components/add-booking-chooser";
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

const byStart = (a: BookingView, b: BookingView) =>
  new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
const byArrival = (a: BookingView, b: BookingView) =>
  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();

export default function TodayPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const today = useTodayBookings(shopId);
  const statusMutation = useBookingStatus(shopId);
  const { open: openAddChooser } = useAddChooser();
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [chargeTarget, setChargeTarget] = useState<BookingView | null>(null);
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

  const now = Date.now();
  const inChair = bookings.filter(
    (booking) => booking.status === "in_progress",
  );
  /* Walk-ins queue in arrival order; the barber serves them FIFO. */
  const walkInQueue = bookings
    .filter(
      (booking) =>
        booking.source === "walk_in" &&
        (booking.status === "arrived" || booking.status === "confirmed"),
    )
    .sort(byArrival);
  /* Appointments keep their reserved time. Once the time is due (or the
   * customer has arrived) they get priority when the chair is free. */
  const appointments = bookings.filter(
    (booking) =>
      booking.source !== "walk_in" &&
      (booking.status === "confirmed" ||
        booking.status === "arrived" ||
        booking.status === "pending"),
  );
  const dueAppointments = appointments
    .filter(
      (booking) =>
        booking.status === "arrived" ||
        new Date(booking.startsAt).getTime() <= now,
    )
    .sort(byStart);
  const dueIds = new Set(dueAppointments.map((booking) => booking.id));
  const laterAppointments = appointments
    .filter((booking) => !dueIds.has(booking.id))
    .sort(byStart);

  const finished = bookings
    .filter(
      (booking) =>
        booking.status === "completed" ||
        booking.status === "cancelled" ||
        booking.status === "rejected" ||
        booking.status === "no_show",
    )
    .sort(byStart);
  const revenue = bookings
    .filter((booking) => booking.status === "completed")
    .reduce(
      (total, booking) =>
        total +
        (booking.chargeCents != null
          ? booking.chargeCents + (booking.tipCents ?? 0)
          : booking.totalCents),
      0,
    );

  const renderCard = (booking: BookingView, options?: { position?: number; highlight?: boolean }) => (
    <BookingCard
      key={booking.id}
      booking={booking}
      timeZone={timeZone}
      onOpen={() => setSelected(booking)}
      onQuickAction={
        booking.status === "completed"
          ? undefined
          : (to) =>
              to === "completed"
                ? setChargeTarget(booking)
                : statusMutation.mutate({ id: booking.id, to })
      }
      busy={
        statusMutation.isPending && statusMutation.variables?.id === booking.id
      }
      queuePosition={options?.position}
      highlight={options?.highlight}
    />
  );

  const hasQueue =
    inChair.length > 0 || walkInQueue.length > 0 || appointments.length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Today"
        description={`${todayLabel} · ${home.data?.shop.name ?? "Your shop"}`}
        action={
          <Button variant="accent" size="sm" onClick={openAddChooser}>
            <PlusIcon size={16} /> Add
          </Button>
        }
      />

      {home.data?.shop.status === "suspended" ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          This shop is paused. The public page is not accepting bookings until
          the platform admin reactivates it.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MiniStat label="In the chair" value={String(inChair.length)} icon={<ScissorsIcon size={15} />} />
        <MiniStat label="Walk-ins waiting" value={String(walkInQueue.length)} icon={<ClockIcon size={15} />} tone="warning" />
        <MiniStat label="Appointments due" value={String(dueAppointments.length)} icon={<CalendarIcon size={15} />} />
        <MiniStat
          label="Done"
          value={String(bookings.filter((b) => b.status === "completed").length)}
          icon={<CheckIcon size={15} />}
          tone="success"
        />
      </div>
      <p className="text-xs text-ink-400">
        Completed value today: LKR {Math.round(revenue / 100).toLocaleString("en-LK")}
      </p>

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
          description="When a customer books online, they will appear here. You can also add a walk-in or an appointment."
          action={
            <Button variant="accent" size="sm" onClick={openAddChooser}>
              <PlusIcon size={15} /> Add to the queue
            </Button>
          }
        />
      ) : (
        <div key={staffFilter ?? "all"} className="animate-fade-up space-y-5">
          {!hasQueue ? (
            <Card className="p-4 text-sm text-ink-500">
              The queue is clear. Finished bookings are below.
            </Card>
          ) : null}

          {inChair.length > 0 ? (
            <section>
              <div className="mb-2 flex items-end justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                  In the chair
                </h2>
                <span className="text-xs text-ink-400">
                  {localDateOf(new Date(), timeZone)}
                </span>
              </div>
              <div className="space-y-2.5">
                {inChair.map((booking) => renderCard(booking))}
              </div>
            </section>
          ) : null}

          {dueAppointments.length > 0 ? (
            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-gold-600">
                  Appointments due — next in line
                </h2>
                <span className="text-xs text-ink-400">
                  Serve after the current cut
                </span>
              </div>
              <div className="space-y-2.5">
                {dueAppointments.map((booking) =>
                  renderCard(booking, { highlight: true }),
                )}
              </div>
            </section>
          ) : null}

          {walkInQueue.length > 0 ? (
            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                  Walk-in queue
                </h2>
                <span className="text-xs text-ink-400">
                  First come, first served
                </span>
              </div>
              <div className="space-y-2.5">
                {walkInQueue.map((booking, index) =>
                  renderCard(booking, { position: index + 1 }),
                )}
              </div>
            </section>
          ) : null}

          {laterAppointments.length > 0 ? (
            <section>
              <div className="mb-2 flex items-end justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
                  Later appointments
                </h2>
                <span className="text-xs text-ink-400">Reserved times</span>
              </div>
              <div className="space-y-2.5">
                {laterAppointments.map((booking) => renderCard(booking))}
              </div>
            </section>
          ) : null}

          {finished.length > 0 ? (
            <section>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-500">
                Finished
              </h2>
              <div className="space-y-2">
                {finished.map((booking) => renderCard(booking))}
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
          ? "border-gold-400/40 bg-gold-400/10"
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
        "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition duration-150 active:scale-[0.95]",
        active
          ? "border-transparent accent-bg"
          : "border-ink-200 bg-paper text-ink-600 hover:border-ink-300",
      )}
    >
      {children}
    </button>
  );
}
