import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveShopId } from "../../../lib/shop";
import {
  useClosures,
  useShopHome,
  useStaff,
  useTimeBlocks,
  shopKeys,
} from "../../../lib/dashboard";
import { api, ApiError } from "../../../lib/api";
import { localDateOf } from "../../../lib/format";
import { useToast } from "../../../components/ui";

/** Owns the time-off screen: queries, form state and all four mutations. */
export function useTimeOff() {
  const shopId = useActiveShopId();
  const home = useShopHome(shopId);
  const staff = useStaff(shopId);
  const isOwner = home.data?.membership.role === "owner";
  const timeZone = home.data?.shop.timezone ?? "Asia/Colombo";
  const closures = useClosures(shopId, isOwner);
  const timeBlocks = useTimeBlocks(shopId);
  const toast = useToast();
  const queryClient = useQueryClient();

  const [closureOpen, setClosureOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  const [closureScope, setClosureScope] = useState("");
  const [closureStart, setClosureStart] = useState(localDateOf(new Date(), timeZone));
  const [closureEnd, setClosureEnd] = useState(localDateOf(new Date(), timeZone));
  const [closureReason, setClosureReason] = useState("");

  const ownStaffId = home.data?.membership.staffId ?? "";
  const [blockStaff, setBlockStaff] = useState("");
  const [blockDate, setBlockDate] = useState(localDateOf(new Date(), timeZone));
  const [blockStart, setBlockStart] = useState("12:00");
  const [blockEnd, setBlockEnd] = useState("13:00");
  const [blockReason, setBlockReason] = useState("");

  useEffect(() => {
    if (!isOwner && ownStaffId) setBlockStaff(ownStaffId);
  }, [isOwner, ownStaffId]);

  const staffName = (id: string | null) =>
    id
      ? staff.data?.staff.find((barber) => barber.id === id)?.displayName ?? "Barber"
      : "Whole shop";

  const addClosure = useMutation({
    mutationFn: () =>
      api.post(
        `/shops/${shopId}/closures`,
        {
          staffId: closureScope || null,
          startsOn: closureStart,
          endsOn: closureEnd,
          reason: closureReason.trim() || null,
        },
        { auth: true },
      ),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Closure added." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.closures(shopId) });
      void queryClient.invalidateQueries({ queryKey: shopKeys.today(shopId) });
      setClosureOpen(false);
      setClosureReason("");
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not add the closure",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  const deleteClosure = useMutation({
    mutationFn: (id: string) =>
      api.delete(`/shops/${shopId}/closures/${id}`, { auth: true }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Closure removed." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.closures(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the closure",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  const addBlock = useMutation({
    mutationFn: () => {
      if (!blockStaff) throw new Error("Choose a barber.");
      const startsAt = new Date(`${blockDate}T${blockStart}:00+05:30`);
      const endsAt = new Date(`${blockDate}T${blockEnd}:00+05:30`);
      if (endsAt <= startsAt) throw new Error("The end time must be after the start.");
      return api.post(
        `/shops/${shopId}/time-blocks`,
        {
          staffId: blockStaff,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          reason: blockReason.trim() || null,
        },
        { auth: true },
      );
    },
    onSuccess: () => {
      toast.push({ tone: "success", title: "Time blocked." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.timeBlocks(shopId) });
      setBlockOpen(false);
      setBlockReason("");
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not block that time",
        description:
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Try again.",
      }),
  });

  const deleteBlock = useMutation({
    mutationFn: (id: string) =>
      api.delete(`/shops/${shopId}/time-blocks/${id}`, { auth: true }),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Time block removed." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.timeBlocks(shopId) });
    },
    onError: (error) =>
      toast.push({
        tone: "error",
        title: "Could not remove the block",
        description: error instanceof ApiError ? error.message : "Try again.",
      }),
  });

  return {
    isOwner,
    timeZone,
    staff,
    closures,
    timeBlocks,
    staffName,
    addClosure,
    deleteClosure,
    addBlock,
    deleteBlock,
    closureOpen,
    setClosureOpen,
    closureScope,
    setClosureScope,
    closureStart,
    setClosureStart,
    closureEnd,
    setClosureEnd,
    closureReason,
    setClosureReason,
    blockOpen,
    setBlockOpen,
    blockStaff,
    setBlockStaff,
    blockDate,
    setBlockDate,
    blockStart,
    setBlockStart,
    blockEnd,
    setBlockEnd,
    blockReason,
    setBlockReason,
  };
}

export type TimeOff = ReturnType<typeof useTimeOff>;
