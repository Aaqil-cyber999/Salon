import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveShopId } from "../../../lib/shop";
import {
  useShopHome,
  useStaff,
  useWorkingHours,
  shopKeys,
} from "../../../lib/dashboard";
import { api, ApiError } from "../../../lib/api";
import { useToast } from "../../../components/ui";
import {
  closedSchedule,
  days,
  scheduleFromHours,
  windowsFromSchedule,
  type Schedule,
  type Window,
} from "./schedule";

/** Owns the working-hours editor: scope, schedule state and save mutation. */
export function useWorkingHoursEditor() {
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
    setSchedule(scheduleFromHours(hours.data?.hours ?? []));
  }, [hours.data]);

  const enabledCount = useMemo(
    () => days.filter((day) => (schedule[day.value] ?? []).length > 0).length,
    [schedule],
  );

  const save = useMutation({
    mutationFn: () => {
      const windows = windowsFromSchedule(schedule);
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
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Try again.",
      }),
  });

  function toggleDay(weekday: number) {
    setSchedule((current) => {
      const windows = current[weekday] ?? [];
      return {
        ...current,
        [weekday]: windows.length > 0 ? [] : [{ start: "09:00", end: "18:00" }],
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

  return {
    home,
    staff,
    isOwner,
    selected,
    setSelected,
    hours,
    schedule,
    enabledCount,
    save,
    toggleDay,
    updateWindow,
    addWindow,
    removeWindow,
  };
}

export type WorkingHoursEditor = ReturnType<typeof useWorkingHoursEditor>;
