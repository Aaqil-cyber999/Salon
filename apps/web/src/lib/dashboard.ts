import {
  keepPreviousData,
  useQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "./api";
import { addDays, localDateOf } from "./format";
import type { BookingStatus, AccountsResponse } from "@barberbook/shared";
import type {
  AdminShopResponse,
  AdminShopsResponse,
  AdminStatsResponse,
  BookingsResponse,
  ClosuresResponse,
  CustomerDetailResponse,
  CustomersResponse,
  ServicesResponse,
  ShopDashboardResponse,
  ShopStatsRecord,
  StaffResponse,
  StatsResponse,
  TimeBlocksResponse,
  TodayResponse,
  WorkingHoursResponse,
} from "../types";

export const shopKeys = {
  all: (shopId: string) => ["shop", shopId] as const,
  home: (shopId: string) => ["shop", shopId, "home"] as const,
  services: (shopId: string) => ["shop", shopId, "services"] as const,
  staff: (shopId: string) => ["shop", shopId, "staff"] as const,
  hours: (shopId: string, staffId: string | null) =>
    ["shop", shopId, "hours", staffId ?? "default"] as const,
  closures: (shopId: string) => ["shop", shopId, "closures"] as const,
  timeBlocks: (shopId: string) => ["shop", shopId, "time-blocks"] as const,
  today: (shopId: string) => ["shop", shopId, "today"] as const,
  bookings: (shopId: string, filters: string) =>
    ["shop", shopId, "bookings", filters] as const,
  stats: (shopId: string, range: string) =>
    ["shop", shopId, "stats", range] as const,
  customers: (shopId: string, q: string) =>
    ["shop", shopId, "customers", q] as const,
  customer: (shopId: string, customerId: string) =>
    ["shop", shopId, "customer", customerId] as const,
  accounts: (shopId: string, from: string, to: string) =>
    ["shop", shopId, "accounts", from, to] as const,
};

/* ------------------------------------------------------------------ */
/* Query option factories                                             */
/* ------------------------------------------------------------------ */
/* Shared by the hooks below and by the prefetcher, so navigation can
 * reuse the exact same cache entries.                                */

export function shopHomeQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.home(shopId),
    queryFn: () =>
      api.get<ShopDashboardResponse>(`/shops/${shopId}`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function servicesQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.services(shopId),
    queryFn: () =>
      api.get<ServicesResponse>(`/shops/${shopId}/services`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function staffQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.staff(shopId),
    queryFn: () =>
      api.get<StaffResponse>(`/shops/${shopId}/staff`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function workingHoursQueryOptions(shopId: string, staffId: string | null) {
  const params = new URLSearchParams();
  if (staffId) params.set("staffId", staffId);
  const query = params.toString();
  return {
    queryKey: shopKeys.hours(shopId, staffId),
    queryFn: () =>
      api.get<WorkingHoursResponse>(
        `/shops/${shopId}/working-hours${query ? `?${query}` : ""}`,
        { auth: true },
      ),
    enabled: Boolean(shopId),
  };
}

export function closuresQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.closures(shopId),
    queryFn: () =>
      api.get<ClosuresResponse>(`/shops/${shopId}/closures`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function timeBlocksQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.timeBlocks(shopId),
    queryFn: () =>
      api.get<TimeBlocksResponse>(`/shops/${shopId}/time-blocks`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function todayQueryOptions(shopId: string) {
  return {
    queryKey: shopKeys.today(shopId),
    queryFn: () =>
      api.get<TodayResponse>(`/shops/${shopId}/bookings/today`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export type BookingFilters = {
  from?: string;
  to?: string;
  status?: BookingStatus;
  staffId?: string;
  limit?: number;
  direction?: "asc" | "desc";
};

export function bookingsQueryOptions(shopId: string, filters: BookingFilters) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.status) params.set("status", filters.status);
  if (filters.staffId) params.set("staffId", filters.staffId);
  if (filters.limit) params.set("limit", String(filters.limit));
  if (filters.direction) params.set("direction", filters.direction);
  const query = params.toString();
  return {
    queryKey: shopKeys.bookings(shopId, query),
    queryFn: () =>
      api.get<BookingsResponse>(
        `/shops/${shopId}/bookings${query ? `?${query}` : ""}`,
        { auth: true },
      ),
    enabled: Boolean(shopId),
    placeholderData: keepPreviousData,
  };
}

export function statsQueryOptions(
  shopId: string,
  range: ShopStatsRecord["range"],
) {
  return {
    queryKey: shopKeys.stats(shopId, range),
    queryFn: () =>
      api.get<StatsResponse>(`/shops/${shopId}/stats?range=${range}`, {
        auth: true,
      }),
    enabled: Boolean(shopId),
    placeholderData: keepPreviousData,
  };
}

export function accountsQueryOptions(
  shopId: string,
  from: string,
  to: string,
) {
  return {
    queryKey: shopKeys.accounts(shopId, from, to),
    queryFn: () =>
      api.get<AccountsResponse>(
        `/shops/${shopId}/accounts?from=${from}&to=${to}`,
        { auth: true },
      ),
    enabled: Boolean(shopId && from && to),
    placeholderData: keepPreviousData,
  };
}

export function customersQueryOptions(shopId: string, q: string) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  const query = params.toString();
  return {
    queryKey: shopKeys.customers(shopId, q),
    queryFn: () =>
      api.get<CustomersResponse>(
        `/shops/${shopId}/customers${query ? `?${query}` : ""}`,
        { auth: true },
      ),
    enabled: Boolean(shopId),
    placeholderData: keepPreviousData,
  };
}

export function customerQueryOptions(shopId: string, customerId: string | null) {
  return {
    queryKey: shopKeys.customer(shopId, customerId ?? ""),
    queryFn: () =>
      api.get<CustomerDetailResponse>(`/shops/${shopId}/customers/${customerId}`, {
        auth: true,
      }),
    enabled: Boolean(shopId && customerId),
  };
}

/* ------------------------------------------------------------------ */
/* Hooks                                                              */
/* ------------------------------------------------------------------ */

export function useShopHome(shopId: string) {
  return useQuery(shopHomeQueryOptions(shopId));
}

export function useServices(shopId: string) {
  return useQuery(servicesQueryOptions(shopId));
}

export function useStaff(shopId: string) {
  return useQuery(staffQueryOptions(shopId));
}

export function useWorkingHours(shopId: string, staffId: string | null) {
  return useQuery(workingHoursQueryOptions(shopId, staffId));
}

export function useClosures(shopId: string, enabled = true) {
  return useQuery({
    ...closuresQueryOptions(shopId),
    enabled: Boolean(shopId) && enabled,
  });
}

export function useTimeBlocks(shopId: string) {
  return useQuery(timeBlocksQueryOptions(shopId));
}

export function useTodayBookings(shopId: string) {
  return useQuery({
    ...todayQueryOptions(shopId),
    refetchInterval: 60_000,
  });
}

export function useBookings(shopId: string, filters: BookingFilters) {
  return useQuery(bookingsQueryOptions(shopId, filters));
}

export function useShopStats(shopId: string, range: ShopStatsRecord["range"]) {
  return useQuery(statsQueryOptions(shopId, range));
}

export function useAccounts(shopId: string, from: string, to: string) {
  return useQuery(accountsQueryOptions(shopId, from, to));
}

export function useCustomers(shopId: string, q: string) {
  return useQuery(customersQueryOptions(shopId, q));
}

export function useCustomer(shopId: string, customerId: string | null) {
  return useQuery(customerQueryOptions(shopId, customerId));
}

/* ------------------------------------------------------------------ */
/* Prefetching                                                        */
/* ------------------------------------------------------------------ */

/**
 * Warm the cache for every main dashboard screen as soon as the shell is
 * mounted. Navigation then renders from cache instead of showing skeletons,
 * while React Query quietly revalidates anything that has gone stale.
 */
export async function prefetchShopDashboard(
  queryClient: QueryClient,
  {
    shopId,
    timeZone = "Asia/Colombo",
    isOwner,
    staffId,
  }: {
    shopId: string;
    timeZone?: string;
    isOwner: boolean;
    staffId: string | null;
  },
): Promise<void> {
  if (!shopId) return;

  const from = localDateOf(new Date(), timeZone);
  const to = localDateOf(addDays(new Date(), 14), timeZone);

  const queries = [
    queryClient.prefetchQuery(servicesQueryOptions(shopId)),
    queryClient.prefetchQuery(staffQueryOptions(shopId)),
    queryClient.prefetchQuery(todayQueryOptions(shopId)),
    queryClient.prefetchQuery(
      bookingsQueryOptions(shopId, { from, to, limit: 200 }),
    ),
    queryClient.prefetchQuery(
      workingHoursQueryOptions(shopId, isOwner ? null : staffId),
    ),
    queryClient.prefetchQuery(timeBlocksQueryOptions(shopId)),
  ];

  if (isOwner) {
    queries.push(
      queryClient.prefetchQuery(closuresQueryOptions(shopId)),
      queryClient.prefetchQuery(statsQueryOptions(shopId, "today")),
      queryClient.prefetchQuery(customersQueryOptions(shopId, "")),
    );
  }

  await Promise.allSettled(queries);
}

/* ------------------------------------------------------------------ */
/* Platform admin                                                     */
/* ------------------------------------------------------------------ */

export function adminShopsQueryOptions(filters: { q?: string; status?: string }) {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  return {
    queryKey: ["admin", "shops", query] as const,
    queryFn: () =>
      api.get<AdminShopsResponse>(`/admin/shops${query ? `?${query}` : ""}`, {
        auth: true,
      }),
    placeholderData: keepPreviousData,
  };
}

export function adminShopQueryOptions(shopId: string) {
  return {
    queryKey: ["admin", "shop", shopId] as const,
    queryFn: () =>
      api.get<AdminShopResponse>(`/admin/shops/${shopId}`, { auth: true }),
    enabled: Boolean(shopId),
  };
}

export function adminStatsQueryOptions() {
  return {
    queryKey: ["admin", "stats"] as const,
    queryFn: () => api.get<AdminStatsResponse>("/admin/stats", { auth: true }),
  };
}

export type AdminBookingFilters = {
  shopId?: string;
  from?: string;
  to?: string;
  status?: BookingStatus;
  limit?: number;
};

export function adminBookingsQueryOptions(filters: AdminBookingFilters = {}) {
  const params = new URLSearchParams();
  if (filters.shopId) params.set("shopId", filters.shopId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.status) params.set("status", filters.status);
  if (filters.limit) params.set("limit", String(filters.limit));
  const query = params.toString();
  return {
    queryKey: ["admin", "bookings", query] as const,
    queryFn: () =>
      api.get<BookingsResponse>(
        `/admin/bookings${query ? `?${query}` : ""}`,
        { auth: true },
      ),
    placeholderData: keepPreviousData,
  };
}

export function useAdminShops(filters: { q?: string; status?: string }) {
  return useQuery(adminShopsQueryOptions(filters));
}

export function useAdminShop(shopId: string) {
  return useQuery(adminShopQueryOptions(shopId));
}

export function useAdminStats() {
  return useQuery(adminStatsQueryOptions());
}

export function useAdminBookings(filters: AdminBookingFilters = {}) {
  return useQuery(adminBookingsQueryOptions(filters));
}

export function prefetchAdminDashboard(queryClient: QueryClient): void {
  void Promise.allSettled([
    queryClient.prefetchQuery(adminStatsQueryOptions()),
    queryClient.prefetchQuery(adminShopsQueryOptions({})),
  ]);
}
