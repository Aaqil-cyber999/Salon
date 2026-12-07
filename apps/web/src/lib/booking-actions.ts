import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BookingStatus } from "@barberbook/shared";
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
    }: {
      id: string;
      to: BookingStatus;
      reason?: string;
    }) =>
      api.patch<BookingResponse>(
        `/shops/${shopId}/bookings/${id}/status`,
        { to, reason: reason || undefined },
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
