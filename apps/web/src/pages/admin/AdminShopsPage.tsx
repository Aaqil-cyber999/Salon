import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { useAdminShops } from "../../lib/dashboard";
import { formatDate } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Badge,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  SkeletonList,
} from "../../components/ui";
import {
  ChevronRightIcon,
  GlobeIcon,
  PlusIcon,
  ScissorsIcon,
  SearchIcon,
} from "../../components/icons";

const filters = [
  { value: "all", label: "All shops" },
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Paused" },
] as const;

type Filter = (typeof filters)[number]["value"];

function shopBadge(status: "pending" | "active" | "suspended") {
  if (status === "pending") {
    return { tone: "warning" as const, label: "Pending approval" };
  }
  if (status === "suspended") {
    return { tone: "danger" as const, label: "Paused" };
  }
  return { tone: "success" as const, label: "Active" };
}

export default function AdminShopsPage() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState<Filter>("all");
  const shops = useAdminShops({
    q: deferredSearch,
    status: filter === "all" ? undefined : filter,
  });
  const list = shops.data?.shops ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shops"
        description="Search, review and pause any barbershop on the platform."
        action={
          <Link
            to="/admin/shops/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink-950 px-4 text-sm font-medium text-paper transition hover:bg-ink-800"
          >
            <PlusIcon size={16} /> Create shop
          </Link>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon
            size={17}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
          />
          <Input
            className="pl-10"
            placeholder="Search by shop name or link"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search shops"
          />
        </div>
        <div className="inline-flex shrink-0 rounded-xl border border-ink-200 bg-paper p-1">
          {filters.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition",
                filter === option.value
                  ? "bg-ink-950 text-paper shadow-sm"
                  : "text-ink-500 hover:text-ink-900",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {shops.isLoading ? (
        <SkeletonList rows={5} />
      ) : shops.isError ? (
        <ErrorState
          message="Could not load shops."
          onRetry={() => void shops.refetch()}
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<GlobeIcon size={22} />}
          title="No shops match"
          description="Try a different search or status filter."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-ink-100 bg-paper">
          {list.map((record, index) => (
            <Link
              key={record.shop.id}
              to={`/admin/shops/${record.shop.id}`}
              className={cn(
                "flex items-center gap-3 px-4 py-3.5 transition hover:bg-ink-50/60",
                index > 0 && "border-t border-ink-100",
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl accent-soft accent-text">
                <ScissorsIcon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-ink-950">
                    {record.shop.name}
                  </span>
                  <Badge tone={shopBadge(record.shop.status).tone}>
                    {shopBadge(record.shop.status).label}
                  </Badge>
                </span>
                <span className="block truncate text-xs text-ink-500">
                  /shop/{record.shop.slug}
                  {record.ownerEmail ? ` · ${record.ownerEmail}` : " · no owner"}
                </span>
              </span>
              <span className="hidden shrink-0 text-right sm:block">
                <span className="block text-xs font-medium tabular-nums text-ink-700">
                  {record.bookingCount} bookings
                </span>
                <span className="block text-[11px] text-ink-400">
                  since {formatDate(record.shop.createdAt)}
                </span>
              </span>
              <ChevronRightIcon size={16} className="text-ink-300" />
            </Link>
          ))}
        </div>
      )}

      <p className="text-center text-[11px] text-ink-400">
        {list.length} {list.length === 1 ? "shop" : "shops"} shown
      </p>
    </div>
  );
}
