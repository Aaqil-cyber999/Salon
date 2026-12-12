import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BookingStatus, PaymentMethod } from "@barberbook/shared";
import { api, ApiError } from "./api";
import type { BookingResponse } from "../types";
import { useToast } from "../components/ui";
import { shopKeys } from "./dashboard";

export function useBookingStatus(shopId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({
      id,
      to,
      reason,
      chargeCents,
      tipCents,
      paymentMethod,
    }: {
      id: string;
      to: BookingStatus;
      reason?: string;
      chargeCents?: number;
      tipCents?: number;
      paymentMethod?: PaymentMethod;
    }) =>
      api.patch<BookingResponse>(
        `/shops/${shopId}/bookings/${id}/status`,
        {
          to,
          reason: reason || undefined,
          chargeCents,
          tipCents,
          paymentMethod,
        },
        { auth: true },
      ),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking updated." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.today(shopId) });
      void queryClient.invalidateQueries({
        queryKey: ["shop", shopId, "bookings"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["shop", shopId, "stats"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["shop", shopId, "accounts"],
      });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: "Could not update the booking",
        description:
          error instanceof ApiError ? error.message : "Please try again.",
      });
    },
  });
}

/** Owner-only: move a booking to another barber and/or time. */
export function useBookingReschedule(shopId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({
      id,
      startsAt,
      staffId,
    }: {
      id: string;
      startsAt: string;
      staffId: string;
    }) =>
      api.post<BookingResponse>(
        `/shops/${shopId}/bookings/${id}/reschedule`,
        { startsAt, staffId },
        { auth: true },
      ),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking reassigned." });
      void queryClient.invalidateQueries({ queryKey: shopKeys.today(shopId) });
      void queryClient.invalidateQueries({
        queryKey: ["shop", shopId, "bookings"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["shop", shopId, "stats"],
      });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: "Could not reassign the booking",
        description:
          error instanceof ApiError ? error.message : "Please try again.",
      });
    },
  });
}

/** Platform-admin: update any booking's status across shops. */
export function useAdminBookingStatus() {
  const queryClient = useQueryClient();
  const toast = useToast();

  return useMutation({
    mutationFn: ({
      id,
      to,
      reason,
      chargeCents,
      tipCents,
      paymentMethod,
    }: {
      id: string;
      to: BookingStatus;
      reason?: string;
      chargeCents?: number;
      tipCents?: number;
      paymentMethod?: PaymentMethod;
    }) =>
      api.patch<BookingResponse>(
        `/admin/bookings/${id}/status`,
        {
          to,
          reason: reason || undefined,
          chargeCents,
          tipCents,
          paymentMethod,
        },
        { auth: true },
      ),
    onSuccess: () => {
      toast.push({ tone: "success", title: "Booking updated." });
      void queryClient.invalidateQueries({ queryKey: ["admin", "bookings"] });
    },
    onError: (error) => {
      toast.push({
        tone: "error",
        title: "Could not update the booking",
        description:
          error instanceof ApiError ? error.message : "Please try again.",
      });
    },
  });
}
