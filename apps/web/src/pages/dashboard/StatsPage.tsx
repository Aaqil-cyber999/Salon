import { useState } from "react";
import type { ShopStatsRecord } from "../../types";
import { useActiveShopId } from "../../lib/shop";
import { useShopHome, useShopStats } from "../../lib/dashboard";
import { formatMoney } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Card,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
} from "../../components/ui";
import { ChartIcon, CheckIcon, ClockIcon, ScissorsIcon } from "../../components/icons";

const ranges: Array<{ value: ShopStatsRecord["range"]; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

export default function StatsPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const [range, setRange] = useState<ShopStatsRecord["range"]>("today");
  const stats = useShopStats(shopId, range);

  const isOwner = home.data?.membership.role === "owner";
  const currency = home.data?.shop.currency ?? "LKR";
  const data = stats.data?.stats;

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <PageHeader title="Stats" />
        <Card className="p-5 text-sm text-ink-500">
          Stats are available to the shop owner.
        </Card>
      </div>
    );
  }

  const breakdown = data
    ? [
        { label: "Pending", value: data.pending, className: "bg-amber-400" },
        { label: "Confirmed", value: data.confirmed, className: "bg-brand-500" },
        { label: "Arrived", value: data.arrived, className: "bg-sky-500" },
        { label: "In chair", value: data.inProgress, className: "bg-sky-600" },
        { label: "Completed", value: data.completed, className: "bg-ink-700" },
        { label: "Cancelled", value: data.cancelled, className: "bg-danger-500" },
        { label: "Rejected", value: data.rejected, className: "bg-danger-600" },
        { label: "No-show", value: data.noShow, className: "bg-ink-400" },
      ]
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stats"
        description="A quick read on the book. Revenue counts what you recorded on completed bookings."
      />

      <div className="inline-flex rounded-xl border border-ink-200 bg-paper p-1">
        {ranges.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setRange(option.value)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition",
              range === option.value
                ? "accent-bg shadow-sm"
                : "text-ink-500 hover:text-ink-900",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {stats.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : stats.isError || !data ? (
        <ErrorState
          message="Could not load stats."
          onRetry={() => void stats.refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Bookings"
              value={String(data.total)}
              hint={`${data.from} to ${data.to}`}
              icon={<ScissorsIcon size={15} />}
            />
            <StatCard
              label="Completed"
              value={String(data.completed)}
              hint={`${data.confirmed + data.arrived + data.inProgress} still active`}
              icon={<CheckIcon size={15} />}
            />
            <StatCard
              label="Waiting"
              value={String(data.pending)}
              hint="Awaiting approval"
              icon={<ClockIcon size={15} />}
            />
            <StatCard
              label="Revenue"
              value={formatMoney(data.collectedRevenueCents, currency)}
              hint={`${data.completed} completed`}
              icon={<ChartIcon size={15} />}
            />
          </div>

          <Card className="p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-ink-900">Status mix</h2>
                <p className="text-xs text-ink-500">
                  Where the bookings ended up in this period.
                </p>
              </div>
              <span className="text-xs text-ink-400">{data.total} total</span>
            </div>
            {data.total === 0 ? (
              <p className="mt-4 rounded-xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">
                No bookings in this period yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {breakdown
                  .filter((entry) => entry.value > 0)
                  .map((entry) => (
                    <div key={entry.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink-700">{entry.label}</span>
                        <span className="tabular-nums text-ink-500">
                          {entry.value} · {Math.round((entry.value / data.total) * 100)}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-100">
                        <div
                          className={cn("h-full rounded-full", entry.className)}
                          style={{ width: `${(entry.value / data.total) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </Card>

          <p className="text-center text-[11px] text-ink-400">
            Revenue is the amount recorded when a booking is completed — service
            charge plus tip — in this period.
          </p>
        </>
      )}
    </div>
  );
}
