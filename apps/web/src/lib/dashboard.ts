import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { BookingStatus } from "@barberbook/shared";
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
};

export function useShopHome(shopId: string) {
  return useQuery({
    queryKey: shopKeys.home(shopId),
    queryFn: () =>
      api.get<ShopDashboardResponse>(`/shops/${shopId}`, { auth: true }),
    enabled: Boolean(shopId),
  });
}

export function useServices(shopId: string) {
  return useQuery({
    queryKey: shopKeys.services(shopId),
    queryFn: () =>
      api.get<ServicesResponse>(`/shops/${shopId}/services`, { auth: true }),
    enabled: Boolean(shopId),
  });
}

export function useStaff(shopId: string) {
  return useQuery({
    queryKey: shopKeys.staff(shopId),
    queryFn: () =>
      api.get<StaffResponse>(`/shops/${shopId}/staff`, { auth: true }),
    enabled: Boolean(shopId),
  });
}

export function useWorkingHours(shopId: string, staffId: string | null) {
  return useQuery({
    queryKey: shopKeys.hours(shopId, staffId),
    queryFn: () => {
      const params = new URLSearchParams();
      if (staffId) params.set("staffId", staffId);
      const query = params.toString();
      return api.get<WorkingHoursResponse>(
        `/shops/${shopId}/working-hours${query ? `?${query}` : ""}`,
        { auth: true },
      );
    },
    enabled: Boolean(shopId),
  });
}

export function useClosures(shopId: string, enabled = true) {
  return useQuery({
    queryKey: shopKeys.closures(shopId),
    queryFn: () =>
      api.get<ClosuresResponse>(`/shops/${shopId}/closures`, { auth: true }),
    enabled: Boolean(shopId) && enabled,
  });
}

export function useTimeBlocks(shopId: string) {
  return useQuery({
    queryKey: shopKeys.timeBlocks(shopId),
    queryFn: () =>
      api.get<TimeBlocksResponse>(`/shops/${shopId}/time-blocks`, { auth: true }),
    enabled: Boolean(shopId),
  });
}

export function useTodayBookings(shopId: string) {
  return useQuery({
    queryKey: shopKeys.today(shopId),
    queryFn: () =>
      api.get<TodayResponse>(`/shops/${shopId}/bookings/today`, { auth: true }),
    enabled: Boolean(shopId),
    refetchInterval: 60_000,
  });
}

export function useBookings(
  shopId: string,
  filters: {
    from?: string;
    to?: string;
    status?: BookingStatus;
    staffId?: string;
    limit?: number;
  },
) {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.status) params.set("status", filters.status);
  if (filters.staffId) params.set("staffId", filters.staffId);
  if (filters.limit) params.set("limit", String(filters.limit));
  const query = params.toString();
  return useQuery({
    queryKey: shopKeys.bookings(shopId, query),
    queryFn: () =>
      api.get<BookingsResponse>(
        `/shops/${shopId}/bookings${query ? `?${query}` : ""}`,
        { auth: true },
      ),
    enabled: Boolean(shopId),
  });
}

export function useShopStats(shopId: string, range: ShopStatsRecord["range"]) {
  return useQuery({
    queryKey: shopKeys.stats(shopId, range),
    queryFn: () =>
      api.get<StatsResponse>(`/shops/${shopId}/stats?range=${range}`, {
        auth: true,
      }),
    enabled: Boolean(shopId),
  });
}

export function useCustomers(shopId: string, q: string) {
  return useQuery({
    queryKey: shopKeys.customers(shopId, q),
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const query = params.toString();
      return api.get<CustomersResponse>(
        `/shops/${shopId}/customers${query ? `?${query}` : ""}`,
        { auth: true },
      );
    },
    enabled: Boolean(shopId),
  });
}

export function useCustomer(shopId: string, customerId: string | null) {
  return useQuery({
    queryKey: shopKeys.customer(shopId, customerId ?? ""),
    queryFn: () =>
      api.get<CustomerDetailResponse>(
        `/shops/${shopId}/customers/${customerId}`,
        { auth: true },
      ),
    enabled: Boolean(shopId && customerId),
  });
}

/* ------------------------------------------------------------------ */
/* Platform admin                                                     */
/* ------------------------------------------------------------------ */

export function useAdminShops(filters: { q?: string; status?: string }) {
  const params = new URLSearchParams();
  if (filters.q?.trim()) params.set("q", filters.q.trim());
  if (filters.status) params.set("status", filters.status);
  const query = params.toString();
  return useQuery({
    queryKey: ["admin", "shops", query],
    queryFn: () =>
      api.get<AdminShopsResponse>(
        `/admin/shops${query ? `?${query}` : ""}`,
        { auth: true },
      ),
  });
}

export function useAdminShop(shopId: string) {
  return useQuery({
    queryKey: ["admin", "shop", shopId],
    queryFn: () =>
      api.get<AdminShopResponse>(`/admin/shops/${shopId}`, { auth: true }),
    enabled: Boolean(shopId),
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => api.get<AdminStatsResponse>("/admin/stats", { auth: true }),
  });
}
