import { useQueries } from "@tanstack/react-query";
import type { BookingView } from "@barberbook/shared";
import { publicApi } from "../../../lib/public-api";
import { readManageTokens } from "../../../lib/manage-tokens";

const ACTIVE_STATUSES = new Set([
  "pending",
  "confirmed",
  "arrived",
  "in_progress",
]);

export type SavedBookingEntry = {
  token: string;
  booking: BookingView;
};

/**
 * Checks localStorage for manage tokens from this shop and fetches their
 * bookings, separating active upcoming appointments from cancelled/completed
 * or past ones (which go into History).
 */
export function useExistingBooking(slug: string) {
  const tokens = readManageTokens(slug);

  const queries = useQueries({
    queries: tokens.map((token) => ({
      queryKey: ["existing-booking", slug, token],
      queryFn: () => publicApi.getBooking(token),
      enabled: Boolean(token),
      staleTime: 30_000,
      retry: false,
    })),
  });

  const activeBookings: SavedBookingEntry[] = [];
  const historyBookings: SavedBookingEntry[] = [];
  const now = Date.now();

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const booking = queries[index]?.data?.booking;
    if (!booking) continue;

    const isOngoing =
      booking.status === "arrived" || booking.status === "in_progress";
    const isFutureActive =
      ACTIVE_STATUSES.has(booking.status) &&
      new Date(booking.startsAt).getTime() > now;

    if (isOngoing || isFutureActive) {
      activeBookings.push({ token, booking });
    } else {
      historyBookings.push({ token, booking });
    }
  }

  const latestActive = activeBookings[0] ?? null;

  return {
    booking: latestActive?.booking ?? null,
    token: latestActive?.token ?? null,
    activeBookings,
    historyBookings,
    isLoading: queries.some((query) => query.isLoading),
  };
}
