import { Link } from "react-router-dom";
import { useAdminShops, useAdminStats } from "../../lib/dashboard";
import { formatDate } from "../../lib/format";
import {
  Badge,
  Card,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
} from "../../components/ui";
import {
  CalendarIcon,
  ChevronRightIcon,
  GlobeIcon,
  PlusIcon,
  ScissorsIcon,
  ShieldIcon,
} from "../../components/icons";

function shopBadge(status: "pending" | "active" | "suspended") {
  if (status === "pending") {
    return { tone: "warning" as const, label: "Pending approval" };
  }
  if (status === "suspended") {
    return { tone: "danger" as const, label: "Paused" };
  }
  return { tone: "success" as const, label: "Active" };
}

export default function AdminOverviewPage() {
  const stats = useAdminStats();
  const shops = useAdminShops({});

  const data = stats.data?.stats;
  const recent = (shops.data?.shops ?? []).slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform overview"
        description="Every barbershop on bookbarber.lk, at a glance."
        action={
          <Link
            to="/admin/shops/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink-950 px-4 text-sm font-medium text-paper transition hover:bg-ink-800"
          >
            <PlusIcon size={16} /> Create shop
          </Link>
        }
      />

      {stats.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : stats.isError || !data ? (
        <ErrorState
          message="Could not load platform stats."
          onRetry={() => void stats.refetch()}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            label="Shops"
            value={String(data.shops)}
            hint={`${data.activeShops} active · ${data.pendingShops} pending · ${data.suspendedShops} paused`}
            icon={<GlobeIcon size={15} />}
          />
          <StatCard
            label="Active shops"
            value={String(data.activeShops)}
            hint="Taking online bookings"
            icon={<ShieldIcon size={15} />}
          />
          <StatCard
            label="Bookings today"
            value={String(data.bookingsToday)}
            hint="Across every shop"
            icon={<CalendarIcon size={15} />}
          />
          <StatCard
            label="Upcoming"
            value={String(data.bookingsUpcoming)}
            hint="Pending and confirmed"
            icon={<ScissorsIcon size={15} />}
          />
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-end justify-between gap-4 border-b border-ink-100 px-4 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Newest shops</h2>
            <p className="text-xs text-ink-500">Most recently created first.</p>
          </div>
          <Link
            to="/admin/shops"
            className="text-xs font-semibold text-brand-700 hover:underline"
          >
            View all
          </Link>
        </div>

        {shops.isLoading ? (
          <div className="space-y-3 p-4">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        ) : shops.isError ? (
          <div className="p-4">
            <ErrorState
              message="Could not load shops."
              onRetry={() => void shops.refetch()}
            />
          </div>
        ) : recent.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-500">
            No shops yet. Create the first one.
          </p>
        ) : (
          <div>
            {recent.map((record, index) => (
              <Link
                key={record.shop.id}
                to={`/admin/shops/${record.shop.id}`}
                className={`flex items-center gap-3 px-4 py-3 transition hover:bg-ink-50/60 ${
                  index > 0 ? "border-t border-ink-100" : ""
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl accent-soft accent-text">
                  <ScissorsIcon size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink-950">
                    {record.shop.name}
                  </span>
                  <span className="block truncate text-xs text-ink-500">
                    /shop/{record.shop.slug}
                    {record.ownerEmail ? ` · ${record.ownerEmail}` : ""}
                  </span>
                </span>
                <span className="hidden text-xs text-ink-400 sm:block">
                  {record.bookingCount} bookings
                </span>
                <Badge tone={shopBadge(record.shop.status).tone}>
                  {shopBadge(record.shop.status).label}
                </Badge>
                <ChevronRightIcon size={16} className="text-ink-300" />
              </Link>
            ))}
          </div>
        )}
      </Card>

      <p className="text-center text-[11px] text-ink-400">
        Times shown in Asia/Colombo. Shop created dates reflect your local
        browser timezone.
        {recent[0] ? ` Latest: ${formatDate(recent[0].shop.createdAt)}.` : ""}
      </p>
    </div>
  );
}
