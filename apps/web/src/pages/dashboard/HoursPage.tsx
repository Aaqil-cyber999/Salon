import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveShopId } from "../../lib/shop";
import {
  useShopHome,
  useStaff,
  useWorkingHours,
  shopKeys,
} from "../../lib/dashboard";
import { api, ApiError } from "../../lib/api";
import { minutesToTime, timeToMinutes } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Button,
  Card,
  ErrorState,
  Input,
  PageHeader,
  useToast,
} from "../../components/ui";
import { PlusIcon, TrashIcon } from "../../components/icons";

const days = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
  { value: 7, label: "Sunday", short: "Sun" },
];

type Window = { start: string; end: string };
type Schedule = Record<number, Window[]>;

const closedSchedule = (): Schedule => ({
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
  6: [],
  7: [],
});

export default function HoursPage() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();

  const isOwner = home.data?.membership.role === "owner";
  const ownStaffId = home.data?.membership.staffId ?? null;
  const [selected, setSelected] = useState<string | null>(null);
  const effectiveStaffId = isOwner ? selected : ownStaffId;
  const hours = useWorkingHours(shopId, effectiveStaffId);
  const [schedule, setSchedule] = useState<Schedule>(closedSchedule);

  useEffect(() => {
    if (!isOwner && ownStaffId) setSelected(ownStaffId);
  }, [isOwner, ownStaffId]);

  useEffect(() => {
    const next = closedSchedule();
    for (const window of hours.data?.hours ?? []) {
      const list = next[window.weekday] ?? [];
      list.push({
        start: minutesToTime(window.startMinute),
        end: minutesToTime(window.endMinute),
      });
      next[window.weekday] = list;
    }
    setSchedule(next);
  }, [hours.data]);

  const enabledCount = useMemo(
    () => days.filter((day) => (schedule[day.value] ?? []).length > 0).length,
    [schedule],
  );

  const save = useMutation({
    mutationFn: () => {
      const windows = days.flatMap((day) =>
        (schedule[day.value] ?? []).map((window) => ({
          weekday: day.value,
          startMinute: timeToMinutes(window.start),
          endMinute: timeToMinutes(window.end),
        })),
      );
      for (const window of windows) {
        if (window.startMinute >= window.endMinute) {
          throw new Error("Each window needs an end time after its start time.");
        }
      }
      return api.put(
        `/shops/${shopId}/working-hours`,
        { staffId: effectiveStaffId, windows },
        { auth: true },
      );
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Working hours saved." });
      void queryClient.invalidateQueries({
        queryKey: shopKeys.hours(shopId, effectiveStaffId),
      });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not save the hours",
        description:
          error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Try again.",
      }),
  });

  function toggleDay(weekday: number) {
    setSchedule((current) => {
      const windows = current[weekday] ?? [];
      return {
        ...current,
        [weekday]:
          windows.length > 0
            ? []
            : [{ start: "09:00", end: "18:00" }],
      };
    });
  }

  function updateWindow(weekday: number, index: number, patch: Partial<Window>) {
    setSchedule((current) => {
      const windows = [...(current[weekday] ?? [])];
      windows[index] = { ...windows[index], ...patch };
      return { ...current, [weekday]: windows };
    });
  }

  function addWindow(weekday: number) {
    setSchedule((current) => {
      const windows = [...(current[weekday] ?? [])];
      const last = windows[windows.length - 1];
      const start = last ? last.end : "09:00";
      windows.push({ start, end: "18:00" });
      return { ...current, [weekday]: windows };
    });
  }

  function removeWindow(weekday: number, index: number) {
    setSchedule((current) => {
      const windows = (current[weekday] ?? []).filter((_, i) => i !== index);
      return { ...current, [weekday]: windows };
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Working hours"
        description="The hours the shop, or a barber, can take appointments."
        action={
          <Button
            variant="accent"
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            Save hours
          </Button>
        }
      />

      {isOwner && (staff.data?.staff.length ?? 0) > 1 ? (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
          <ScopeChip
            active={selected === null}
            onClick={() => setSelected(null)}
          >
            Shop default
          </ScopeChip>
          {staff.data?.staff.map((barber) => (
            <ScopeChip
              key={barber.id}
              active={selected === barber.id}
              onClick={() => setSelected(barber.id)}
            >
              {barber.displayName}
            </ScopeChip>
          ))}
        </div>
      ) : null}

      <p className="text-xs leading-relaxed text-ink-500">
        {selected === null
          ? "Shop default hours apply to everyone. Set a barber's own hours to override or narrow their availability."
          : "These hours replace the shop default for this barber. Availability is the overlap of shop and barber windows."}{" "}
        {enabledCount} of 7 days open.
      </p>

      {hours.isLoading ? (
        <Card className="p-6 text-sm text-ink-500">Loading working hours…</Card>
      ) : hours.isError ? (
        <ErrorState
          message="Could not load working hours."
          onRetry={() => void hours.refetch()}
        />
      ) : (
        <div className="space-y-2.5">
          {days.map((day) => {
            const windows = schedule[day.value] ?? [];
            const open = windows.length > 0;
            return (
              <Card
                key={day.value}
                className={cn("p-4", !open && "bg-ink-50/40")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={open}
                      onClick={() => toggleDay(day.value)}
                      className={cn(
                        "relative h-6 w-11 shrink-0 rounded-full transition",
                        open ? "accent-bg" : "bg-ink-200",
                      )}
                    >
                      <span
                        className={cn(
                          "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition",
                          open ? "left-[22px]" : "left-0.5",
                        )}
                      />
                    </button>
                    <div>
                      <p className="text-sm font-semibold text-ink-950">
                        {day.label}
                      </p>
                      <p className="text-xs text-ink-400">
                        {open ? `${windows.length} window${windows.length > 1 ? "s" : ""}` : "Closed"}
                      </p>
                    </div>
                  </div>
                  {open ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => addWindow(day.value)}
                    >
                      <PlusIcon size={14} /> Split shift
                    </Button>
                  ) : null}
                </div>

                {open ? (
                  <div className="mt-3 space-y-2 border-t border-ink-100 pt-3">
                    {windows.map((window, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-2"
                      >
                        <Input
                          type="time"
                          value={window.start}
                          onChange={(event) =>
                            updateWindow(day.value, index, {
                              start: event.target.value,
                            })
                          }
                          className="h-10 max-w-[130px]"
                          aria-label={`${day.label} start`}
                        />
                        <span className="text-xs text-ink-400">to</span>
                        <Input
                          type="time"
                          value={window.end}
                          onChange={(event) =>
                            updateWindow(day.value, index, {
                              end: event.target.value,
                            })
                          }
                          className="h-10 max-w-[130px]"
                          aria-label={`${day.label} end`}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove window"
                          onClick={() => removeWindow(day.value, index)}
                        >
                          <TrashIcon size={15} />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          variant="accent"
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Save working hours
        </Button>
      </div>
    </div>
  );
}

function ScopeChip({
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
