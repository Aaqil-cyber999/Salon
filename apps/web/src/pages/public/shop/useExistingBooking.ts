import { useQuery } from "@tanstack/react-query";
import { publicApi } from "../../../lib/public-api";
import { readManageTokens } from "../../../lib/manage-tokens";

const ACTIVE_STATUSES = new Set(["pending", "confirmed"]);

/**
 * Checks localStorage for manage tokens from this shop and fetches the most
 * recent booking. Returns the booking only if it is pending/confirmed and in
 * the future — otherwise null (the customer sees the normal booking form).
 */
export function useExistingBooking(slug: string) {
  const tokens = readManageTokens(slug);
  const latestToken = tokens[0] ?? null;

  const query = useQuery({
    queryKey: ["existing-booking", slug, latestToken],
    queryFn: () => publicApi.getBooking(latestToken!),
    enabled: Boolean(latestToken),
    staleTime: 30_000,
    retry: false,
  });

  const booking = query.data?.booking ?? null;

  if (!booking || !latestToken) {
    return { booking: null, token: null, isLoading: query.isLoading };
  }

  const isActive =
    ACTIVE_STATUSES.has(booking.status) &&
    new Date(booking.startsAt).getTime() > Date.now();

  if (!isActive) {
    return { booking: null, token: null, isLoading: query.isLoading };
  }

  return { booking, token: latestToken, isLoading: query.isLoading };
}
