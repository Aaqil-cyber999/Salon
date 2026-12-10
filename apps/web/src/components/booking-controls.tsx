import type { AvailabilitySlot } from "@barberbook/shared";
import { cn } from "../lib/cn";
import { dateLabel, formatTime } from "../lib/format";
import { useI18n } from "../lib/i18n";

export function DateStrip({
  dates,
  selected,
  onSelect,
  available,
  loading,
}: {
  dates: string[];
  selected: string;
  onSelect: (date: string) => void;
  available?: Set<string>;
  loading?: boolean;
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {dates.map((date) => {
        const disabled = available ? !available.has(date) : false;
        const isSelected = date === selected;
        return (
          <button
            key={date}
            type="button"
            disabled={disabled || loading}
            onClick={() => onSelect(date)}
            className={cn(
              "flex min-w-[68px] shrink-0 flex-col items-center rounded-xl border px-2 py-2.5 text-center transition",
              isSelected
                ? "border-transparent accent-bg shadow-sm"
                : "border-ink-200 bg-paper text-ink-700 hover:border-ink-300",
              disabled && !isSelected && "cursor-not-allowed opacity-40",
            )}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-75">
              {new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-LK", {
                weekday: "short",
              })}
            </span>
            <span className="mt-0.5 text-lg font-semibold leading-none">
              {new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-LK", {
                day: "numeric",
              })}
            </span>
            <span className="mt-0.5 text-[10px] uppercase opacity-70">
              {new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-LK", {
                month: "short",
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function TimeSlotGrid({
  slots,
  selected,
  onSelect,
  timeZone = "Asia/Colombo",
}: {
  slots: AvailabilitySlot[];
  selected: string | null;
  onSelect: (startsAt: string) => void;
  timeZone?: string;
}) {
  const { t } = useI18n();
  const groups = slots.reduce<Record<string, AvailabilitySlot[]>>(
    (accumulator, slot) => {
      const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone,
          hour: "2-digit",
          hour12: false,
        }).format(new Date(slot.startsAt)),
      );
      const key = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
      (accumulator[key] ??= []).push(slot);
      return accumulator;
    },
    {},
  );

  const order = ["Morning", "Afternoon", "Evening"];

  return (
    <div className="space-y-4">
      {order.map((label) => {
        const entries = groups[label];
        if (!entries?.length) return null;
        return (
          <div key={label}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">
              {t(label)}
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {entries.map((slot) => {
                const isSelected = slot.startsAt === selected;
                return (
                  <button
                    key={slot.startsAt}
                    type="button"
                    onClick={() => onSelect(slot.startsAt)}
                    className={cn(
                      "h-11 rounded-lg border text-sm font-medium tabular-nums transition",
                      isSelected
                        ? "border-transparent accent-bg shadow-sm"
                        : "border-ink-200 bg-paper text-ink-800 hover:border-brand-300 hover:bg-brand-50/40",
                    )}
                  >
                    {formatTime(slot.startsAt, timeZone)}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DateSummary({ date }: { date: string }) {
  return (
    <span className="text-sm font-medium text-ink-600">{dateLabel(date)}</span>
  );
}
