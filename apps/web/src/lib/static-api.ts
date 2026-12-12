import {
  addLocalDays,
  endOfLocalDayUtc,
  isoWeekdayOf,
  localDateOf,
  normalizeSriLankanPhone,
  startOfLocalDayUtc,
  type AccountsResponse,
  type BookingStatus,
} from "@barberbook/shared";
import type {
  AdminShopRecord,
  AdminShopResponse,
  AdminShopsResponse,
  AdminStatsResponse,
  BookingsResponse,
  ClosuresResponse,
  CustomerDetailResponse,
  CustomersResponse,
  CustomerSummary,
  Membership,
  ServiceRecord,
  ServicesResponse,
  SettingsRecord,
  ShopDashboardResponse,
  ShopRecord,
  ShopStatsRecord,
  StaffRecord,
  StaffResponse,
  StatsResponse,
  TimeBlocksResponse,
  TodayResponse,
  WorkingHourRecord,
  WorkingHoursResponse,
} from "../types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./api-error";
import { getSupabase } from "./supabase";

/**
 * The hosted build has no API server. This module services the same REST
 * paths the dashboard/admin pages already call, using Supabase directly
 * (RLS scopes rows, SECURITY DEFINER RPCs own the multi-step writes).
 */

type AnyRow = Record<string, any>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

async function client(): Promise<SupabaseClient> {
  const supabase = await getSupabase();
  if (!supabase) {
    throw new ApiError(
      500,
      "not_configured",
      "Supabase is not configured for this build.",
    );
  }
  return supabase;
}

function notFound(message = "Shop not found."): never {
  throw new ApiError(404, "not_found", message);
}

function raise(error: { message: string; code?: string }): never {
  const code = error.code ?? "static_query_failed";
  const status =
    code === "23505" ? 409 : code === "42501" ? 403 : code === "PGRST116" ? 404 : 400;
  throw new ApiError(status, code, error.message || "Something went wrong.");
}

function mustIso(value: string): string {
  return new Date(value).toISOString();
}

function isoOrNull(value: string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null;
}

function num(value: unknown): number {
  return Number(value ?? 0);
}

/* ------------------------------------------------------------------ */
/* Row mapping                                                        */
/* ------------------------------------------------------------------ */

function mapShop(row: AnyRow): ShopRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    description: row.description,
    logoUrl: row.logo_url,
    accentColor: row.accent_color,
    addressLine: row.address_line,
    city: row.city,
    latitude:
      row.latitude === null || row.latitude === undefined
        ? null
        : Number(row.latitude),
    longitude:
      row.longitude === null || row.longitude === undefined
        ? null
        : Number(row.longitude),
    phone: row.phone,
    whatsappNumber: row.whatsapp_number,
    timezone: row.timezone,
    currency: row.currency,
    suspendedAt: isoOrNull(row.suspended_at),
    suspendedReason: row.suspended_reason,
    createdAt: mustIso(row.created_at),
    updatedAt: mustIso(row.updated_at),
  };
}

function mapSettings(row: AnyRow): SettingsRecord {
  return {
    shopId: row.shop_id,
    bookingMode: row.booking_mode,
    slotIntervalMinutes: num(row.slot_interval_minutes),
    minNoticeMinutes: num(row.min_notice_minutes),
    maxAdvanceDays: num(row.max_advance_days),
    bufferMinutes: num(row.buffer_minutes),
    appointmentFeeCents: num(row.appointment_fee_cents),
    feePolicy: row.fee_policy,
    feePolicyText: row.fee_policy_text,
    allowCustomerCancel: Boolean(row.allow_customer_cancel),
    cancelCutoffMinutes: num(row.cancel_cutoff_minutes),
    allowCustomerReschedule: Boolean(row.allow_customer_reschedule),
    rescheduleCutoffMinutes: num(row.reschedule_cutoff_minutes),
    maxActiveBookingsPerPhone: num(row.max_active_bookings_per_phone),
    allowWalkIns: row.allow_walk_ins === null ? true : Boolean(row.allow_walk_ins),
    updatedAt: mustIso(row.updated_at),
  };
}

function mapService(row: AnyRow): ServiceRecord {
  return {
    id: row.id,
    shopId: row.shop_id,
    name: row.name,
    description: row.description,
    durationMinutes: num(row.duration_minutes),
    priceCents: num(row.price_cents),
    appointmentFeeCents:
      row.appointment_fee_cents === null ? null : num(row.appointment_fee_cents),
    isActive: Boolean(row.is_active),
    sortOrder: num(row.sort_order),
    createdAt: mustIso(row.created_at),
    updatedAt: mustIso(row.updated_at),
  };
}

function mapStaff(row: AnyRow, serviceIds: string[]): StaffRecord {
  return {
    id: row.id,
    shopId: row.shop_id,
    memberId: row.member_id,
    displayName: row.display_name,
    photoUrl: row.photo_url,
    isActive: Boolean(row.is_active),
    sortOrder: num(row.sort_order),
    createdAt: mustIso(row.created_at),
    serviceIds,
  };
}

function mapHour(row: AnyRow): WorkingHourRecord {
  return {
    id: row.id,
    shopId: row.shop_id,
    staffId: row.staff_id,
    weekday: num(row.weekday),
    startMinute: num(row.start_minute),
    endMinute: num(row.end_minute),
  };
}

function mapClosure(row: AnyRow) {
  return {
    id: row.id,
    shopId: row.shop_id,
    staffId: row.staff_id,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    reason: row.reason,
    createdAt: mustIso(row.created_at),
  };
}

function mapTimeBlock(row: AnyRow) {
  return {
    id: row.id,
    shopId: row.shop_id,
    staffId: row.staff_id,
    startsAt: mustIso(row.starts_at),
    endsAt: mustIso(row.ends_at),
    reason: row.reason,
    createdBy: row.created_by,
    createdAt: mustIso(row.created_at),
  };
}

function mapCustomer(row: AnyRow, bookingCount: number): CustomerSummary {
  return {
    id: row.id,
    fullName: row.full_name,
    phoneE164: row.phone_e164,
    createdAt: mustIso(row.created_at),
    lastBookingAt: isoOrNull(row.last_booking_at),
    bookingCount,
  };
}

function mapBooking(
  row: AnyRow,
  shopRow: AnyRow,
  settings: AnyRow,
  staffName: string | null,
) {
  const minutesUntil = (new Date(row.starts_at).getTime() - Date.now()) / 60_000;
  const mutable = row.status === "pending" || row.status === "confirmed";
  return {
    id: row.id,
    reference: row.reference,
    queueToken: row.queue_token ?? null,
    status: row.status as BookingStatus,
    source: row.source,
    startsAt: mustIso(row.starts_at),
    endsAt: mustIso(row.ends_at),
    createdAt: mustIso(row.created_at),
    serviceId: row.service_id,
    serviceName: row.service_name,
    staffId: row.staff_id,
    staffName,
    durationMinutes: num(row.duration_minutes),
    servicePriceCents: num(row.service_price_cents),
    appointmentFeeCents: num(row.appointment_fee_cents),
    totalCents: num(row.total_cents),
    chargeCents:
      row.charge_cents === null || row.charge_cents === undefined
        ? null
        : num(row.charge_cents),
    tipCents: num(row.tip_cents ?? 0),
    paymentMethod: row.payment_method ?? null,
    completedAt: isoOrNull(row.completed_at),
    customerName: row.customer_name,
    customerPhone: row.customer_phone_e164,
    customerNote: row.customer_note,
    internalNote: row.internal_note,
    cancelledBy: row.cancelled_by,
    cancelReason: row.cancel_reason,
    canCancel:
      mutable &&
      Boolean(settings.allow_customer_cancel) &&
      minutesUntil >= num(settings.cancel_cutoff_minutes),
    canReschedule:
      mutable &&
      Boolean(settings.allow_customer_reschedule) &&
      minutesUntil >= num(settings.reschedule_cutoff_minutes),
    shop: {
      id: shopRow.id,
      slug: shopRow.slug,
      name: shopRow.name,
      logoUrl: shopRow.logo_url,
      accentColor: shopRow.accent_color,
      addressLine: shopRow.address_line,
      city: shopRow.city,
      phone: shopRow.phone,
      whatsappNumber: shopRow.whatsapp_number,
      timezone: shopRow.timezone,
      currency: shopRow.currency,
      feePolicy: settings.fee_policy,
      feePolicyText: settings.fee_policy_text,
      allowCustomerCancel: Boolean(settings.allow_customer_cancel),
      cancelCutoffMinutes: num(settings.cancel_cutoff_minutes),
      allowCustomerReschedule: Boolean(settings.allow_customer_reschedule),
      rescheduleCutoffMinutes: num(settings.reschedule_cutoff_minutes),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Shared loaders                                                     */
/* ------------------------------------------------------------------ */

let userIdPromise: Promise<string> | null = null;

/* RLS lets platform admins see every member row, so shop handlers must
 * scope membership lookups to the signed-in user themselves. */
function currentUserId(): Promise<string> {
  if (!userIdPromise) {
    const pending = (async () => {
      const supabase = await client();
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        userIdPromise = null;
        throw new ApiError(401, "unauthorized", "Please sign in again.");
      }
      return data.user.id;
    })();
    userIdPromise = pending;
    pending.catch(() => {
      if (userIdPromise === pending) userIdPromise = null;
    });
  }
  return userIdPromise;
}

async function loadMembershipRow(shopId: string): Promise<Membership> {
  const userId = await currentUserId();
  const { data: member, error } = await (await client())
    .from("shop_members")
    .select("id,role")
    .eq("shop_id", shopId)
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) raise(error);
  if (!member) notFound();

  const { data: staffRow, error: staffError } = await (await client())
    .from("staff")
    .select("id")
    .eq("shop_id", shopId)
    .eq("member_id", (member as AnyRow).id)
    .maybeSingle();
  if (staffError) raise(staffError);

  return {
    shopId,
    role: (member as AnyRow).role as Membership["role"],
    memberId: (member as AnyRow).id,
    staffId: (staffRow as AnyRow | null)?.id ?? null,
  };
}

type ShopContext = {
  shopRow: AnyRow;
  settings: AnyRow;
  staffRows: AnyRow[];
  staffNames: Map<string, string>;
};

async function loadContextRow(shopId: string): Promise<ShopContext> {
  const [shopRes, settingsRes, staffRes] = await Promise.all([
    (await client()).from("shops").select("*").eq("id", shopId).maybeSingle(),
    (await client())
      .from("shop_settings")
      .select("*")
      .eq("shop_id", shopId)
      .maybeSingle(),
    (await client()).from("staff").select("*").eq("shop_id", shopId),
  ]);
  const firstError = shopRes.error ?? settingsRes.error ?? staffRes.error;
  if (firstError) raise(firstError);
  if (!shopRes.data || !settingsRes.data) notFound();

  const shopRow = shopRes.data as AnyRow;
  const settings = settingsRes.data as AnyRow;
  const staffRows = (staffRes.data ?? []) as AnyRow[];
  const staffNames = new Map(staffRows.map((row) => [row.id, row.display_name]));
  return { shopRow, settings, staffRows, staffNames };
}

type ShopBundle = ShopContext & { membership: Membership };

/* Membership, shop, settings and staff in one round trip. The cached promise
 * is scoped to the signed-in user and shop, and is dropped after any write
 * that can change those rows. */
const bundleCache = new Map<
  string,
  { at: number; promise: Promise<ShopBundle> }
>();
const BUNDLE_TTL_MS = 30_000;

function isMissingRpc(error: { message?: string; code?: string }): boolean {
  return (
    error.code === "PGRST202" ||
    /could not find the function|does not exist|schema cache/i.test(
      error.message ?? "",
    )
  );
}

async function loadShopBundle(shopId: string): Promise<ShopBundle> {
  const userId = await currentUserId();
  const key = `${userId}:${shopId}`;
  const hit = bundleCache.get(key);
  if (hit && Date.now() - hit.at < BUNDLE_TTL_MS) return hit.promise;

  const promise = fetchShopBundle(shopId);
  bundleCache.set(key, { at: Date.now(), promise });
  promise.catch(() => {
    if (bundleCache.get(key)?.promise === promise) bundleCache.delete(key);
  });
  return promise;
}

async function fetchShopBundle(shopId: string): Promise<ShopBundle> {
  const { data, error } = await (await client()).rpc("shop_bootstrap", {
    p_shop_id: shopId,
  });
  if (!error) {
    const payload = data as {
      membership?: Membership;
      shop?: AnyRow;
      settings?: AnyRow;
      staff?: AnyRow[];
    } | null;
    if (!payload?.membership || !payload.shop || !payload.settings) notFound();
    const staffRows = payload.staff ?? [];
    return {
      membership: payload.membership,
      shopRow: payload.shop,
      settings: payload.settings,
      staffRows,
      staffNames: new Map(staffRows.map((row) => [row.id, row.display_name])),
    };
  }
  if (!isMissingRpc(error)) raise(error);

  /* Older database without the RPC: keep the previous RLS-scoped queries. */
  const [membership, context] = await Promise.all([
    loadMembershipRow(shopId),
    loadContextRow(shopId),
  ]);
  return { membership, ...context };
}

function invalidateShopBundle(shopId: string) {
  for (const key of [...bundleCache.keys()]) {
    if (key.endsWith(`:${shopId}`)) bundleCache.delete(key);
  }
}

const loadMembership = (shopId: string): Promise<Membership> =>
  loadShopBundle(shopId).then((bundle) => bundle.membership);

const loadContext = (shopId: string): Promise<ShopContext> =>
  loadShopBundle(shopId);

async function listBookingRows(
  shopId: string,
  options: {
    from?: string;
    to?: string;
    status?: string;
    staffId?: string;
    cursor?: string;
    limit?: number;
    timeZone: string;
    direction?: "asc" | "desc";
  },
): Promise<{ rows: AnyRow[]; nextCursor: string | null }> {
  const limit = Math.min(options.limit ?? 50, 200);
  let query = (await client())
    .from("bookings")
    .select("*")
    .eq("shop_id", shopId);

  if (options.from) {
    query = query.gte(
      "starts_at",
      startOfLocalDayUtc(options.from, options.timeZone).toISOString(),
    );
  }
  if (options.to) {
    query = query.lt(
      "starts_at",
      endOfLocalDayUtc(options.to, options.timeZone).toISOString(),
    );
  }
  if (options.status) query = query.eq("status", options.status);
  if (options.staffId) query = query.eq("staff_id", options.staffId);
  if (options.cursor) {
    const cursor = new Date(options.cursor);
    if (!Number.isNaN(cursor.getTime())) {
      query = query.gt("starts_at", cursor.toISOString());
    }
  }

  const { data, error } = await query
    .order("starts_at", {
      ascending: options.direction !== "desc",
    })
    .limit(limit + 1);
  if (error) raise(error);

  const rows = (data ?? []) as AnyRow[];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    rows: items,
    nextCursor:
      hasMore && last ? new Date(last.starts_at).toISOString() : null,
  };
}

async function ownersForShops(
  shopIds: string[],
): Promise<Map<string, { email: string; name: string | null }>> {
  const result = new Map<string, { email: string; name: string | null }>();
  if (shopIds.length === 0) return result;

  const { data: links, error } = await (await client())
    .from("shop_members")
    .select("shop_id,user_id")
    .in("shop_id", shopIds)
    .eq("role", "owner");
  if (error) raise(error);

  const userIds = [...new Set((links ?? []).map((row: AnyRow) => row.user_id))];
  if (userIds.length === 0) return result;

  const { data: profiles, error: profileError } = await (await client())
    .from("profiles")
    .select("id,email,full_name")
    .in("id", userIds);
  if (profileError) raise(profileError);

  const byId = new Map(
    ((profiles ?? []) as AnyRow[]).map((row) => [row.id, row]),
  );
  for (const link of (links ?? []) as AnyRow[]) {
    if (result.has(link.shop_id)) continue;
    const profile = byId.get(link.user_id);
    if (profile) {
      result.set(link.shop_id, {
        email: profile.email,
        name: profile.full_name,
      });
    }
  }
  return result;
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await (await client()).rpc(name, args);
  if (error) {
    /* The transport message is kept for the connection monitor, which must
     * tell a dropped network apart from an ordinary rejected request. */
    throw new ApiError(
      0,
      "network_error",
      "We could not reach the server. Check your connection and try again.",
      { transportMessage: error.message ?? "" },
    );
  }
  const failure = (data as { error?: { code?: string; message?: string } } | null)
    ?.error;
  if (failure) {
    const status =
      failure.code === "not_found"
        ? 404
        : failure.code === "unauthorized"
          ? 401
          : failure.code === "forbidden"
            ? 403
            : failure.code === "slot_unavailable" ||
                failure.code === "conflict" ||
                failure.code === "invalid_transition" ||
                failure.code === "shop_suspended" ||
                failure.code === "booking_limit_reached"
              ? 409
              : 422;
    throw new ApiError(
      status,
      failure.code ?? "conflict",
      failure.message ?? "Something went wrong. Please try again.",
    );
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Write payload mapping                                              */
/* ------------------------------------------------------------------ */

function settingsValues(input: AnyRow): AnyRow {
  const values: AnyRow = { updated_at: new Date().toISOString() };
  const mapping: Array<[string, string]> = [
    ["bookingMode", "booking_mode"],
    ["slotIntervalMinutes", "slot_interval_minutes"],
    ["minNoticeMinutes", "min_notice_minutes"],
    ["maxAdvanceDays", "max_advance_days"],
    ["bufferMinutes", "buffer_minutes"],
    ["appointmentFeeCents", "appointment_fee_cents"],
    ["feePolicy", "fee_policy"],
    ["feePolicyText", "fee_policy_text"],
    ["allowCustomerCancel", "allow_customer_cancel"],
    ["cancelCutoffMinutes", "cancel_cutoff_minutes"],
    ["allowCustomerReschedule", "allow_customer_reschedule"],
    ["rescheduleCutoffMinutes", "reschedule_cutoff_minutes"],
    ["maxActiveBookingsPerPhone", "max_active_bookings_per_phone"],
    ["allowWalkIns", "allow_walk_ins"],
  ];
  for (const [camel, snake] of mapping) {
    if (input[camel] !== undefined) values[snake] = input[camel];
  }
  return values;
}

function shopProfileValues(input: AnyRow): AnyRow {
  const values: AnyRow = { updated_at: new Date().toISOString() };
  const mapping: Array<[string, string]> = [
    ["name", "name"],
    ["description", "description"],
    ["logoUrl", "logo_url"],
    ["accentColor", "accent_color"],
    ["addressLine", "address_line"],
    ["city", "city"],
    ["latitude", "latitude"],
    ["longitude", "longitude"],
    ["phone", "phone"],
    ["whatsappNumber", "whatsapp_number"],
    ["timezone", "timezone"],
  ];
  for (const [camel, snake] of mapping) {
    if (input[camel] !== undefined) values[snake] = input[camel];
  }
  return values;
}

async function replaceStaffServices(
  shopId: string,
  staffId: string,
  serviceIds: string[],
): Promise<void> {
  const removed = await (await client())
    .from("staff_services")
    .delete()
    .eq("shop_id", shopId)
    .eq("staff_id", staffId);
  if (removed.error) raise(removed.error);

  const unique = [...new Set(serviceIds)];
  if (unique.length === 0) return;
  const inserted = await (await client())
    .from("staff_services")
    .insert(
      unique.map((serviceId) => ({
        shop_id: shopId,
        staff_id: staffId,
        service_id: serviceId,
      })),
    );
  if (inserted.error) raise(inserted.error);
}

async function staffWithServices(
  shopId: string,
  staffId: string,
): Promise<StaffRecord> {
  const [rowRes, linkRes] = await Promise.all([
    (await client()).from("staff").select("*").eq("shop_id", shopId).eq("id", staffId).maybeSingle(),
    (await client())
      .from("staff_services")
      .select("service_id")
      .eq("shop_id", shopId)
      .eq("staff_id", staffId),
  ]);
  if (rowRes.error) raise(rowRes.error);
  if (linkRes.error) raise(linkRes.error);
  if (!rowRes.data) notFound("Barber not found.");
  return mapStaff(
    rowRes.data as AnyRow,
    ((linkRes.data ?? []) as AnyRow[]).map((row) => row.service_id),
  );
}

/* ------------------------------------------------------------------ */
/* Shop endpoints                                                     */
/* ------------------------------------------------------------------ */

async function shopHome(shopId: string): Promise<ShopDashboardResponse> {
  const { membership, shopRow, settings } = await loadShopBundle(shopId);
  return {
    shop: mapShop(shopRow),
    settings: mapSettings(settings),
    membership,
  };
}

async function listServices(shopId: string): Promise<ServicesResponse> {
  const { data, error } = await (await client())
    .from("services")
    .select("*")
    .eq("shop_id", shopId)
    .order("sort_order")
    .order("name");
  if (error) raise(error);
  return { services: ((data ?? []) as AnyRow[]).map(mapService) };
}

async function listStaff(shopId: string): Promise<StaffResponse> {
  const [staffRes, linkRes] = await Promise.all([
    (await client())
      .from("staff")
      .select("*")
      .eq("shop_id", shopId)
      .order("sort_order")
      .order("display_name"),
    (await client()).from("staff_services").select("staff_id,service_id").eq("shop_id", shopId),
  ]);
  const error = staffRes.error ?? linkRes.error;
  if (error) raise(error);

  const byStaff = new Map<string, string[]>();
  for (const link of (linkRes.data ?? []) as AnyRow[]) {
    const list = byStaff.get(link.staff_id) ?? [];
    list.push(link.service_id);
    byStaff.set(link.staff_id, list);
  }
  return {
    staff: ((staffRes.data ?? []) as AnyRow[]).map((row) =>
      mapStaff(row, byStaff.get(row.id) ?? []),
    ),
  };
}

async function workingHours(
  shopId: string,
  requestedStaffId: string | undefined,
): Promise<WorkingHoursResponse> {
  const membership = await loadMembership(shopId);
  let staffId: string | null;
  if (membership.role === "staff") {
    if (!membership.staffId) {
      throw new ApiError(
        403,
        "forbidden",
        "Your account is not linked to a barber yet.",
      );
    }
    if (requestedStaffId && requestedStaffId !== membership.staffId) {
      throw new ApiError(403, "forbidden", "You can only manage your own schedule.");
    }
    staffId = membership.staffId;
  } else {
    staffId = requestedStaffId ?? null;
  }

  let query = (await client())
    .from("working_hours")
    .select("*")
    .eq("shop_id", shopId);
  query = staffId === null ? query.is("staff_id", null) : query.eq("staff_id", staffId);
  const { data, error } = await query
    .order("weekday")
    .order("start_minute");
  if (error) raise(error);
  return {
    staffId,
    hours: ((data ?? []) as AnyRow[]).map(mapHour),
  };
}

async function saveWorkingHours(shopId: string, input: AnyRow) {
  const membership = await loadMembership(shopId);
  let staffId: string | null;
  if (membership.role === "staff") {
    if (!membership.staffId) {
      throw new ApiError(403, "forbidden", "Your account is not linked to a barber yet.");
    }
    staffId = membership.staffId;
  } else {
    staffId = input.staffId ?? null;
  }

  let del = (await client()).from("working_hours").delete().eq("shop_id", shopId);
  del = staffId === null ? del.is("staff_id", null) : del.eq("staff_id", staffId);
  const removed = await del;
  if (removed.error) raise(removed.error);

  const windows = (input.windows ?? []) as Array<{
    weekday: number;
    startMinute: number;
    endMinute: number;
  }>;
  if (windows.length > 0) {
    const inserted = await (await client())
      .from("working_hours")
      .insert(
        windows.map((window) => ({
          shop_id: shopId,
          staff_id: staffId,
          weekday: window.weekday,
          start_minute: window.startMinute,
          end_minute: window.endMinute,
        })),
      );
    if (inserted.error) raise(inserted.error);
  }
  return workingHours(shopId, staffId ?? undefined);
}

async function shopBookings(
  shopId: string,
  query: URLSearchParams,
): Promise<BookingsResponse> {
  const [membership, context] = await Promise.all([
    loadMembership(shopId),
    loadContext(shopId),
  ]);
  const staffId =
    membership.role === "staff"
      ? membership.staffId ?? undefined
      : query.get("staffId") ?? undefined;

  const { rows, nextCursor } = await listBookingRows(shopId, {
    from: query.get("from") ?? undefined,
    to: query.get("to") ?? undefined,
    status: query.get("status") ?? undefined,
    staffId,
    cursor: query.get("cursor") ?? undefined,
    limit: query.get("limit") ? Number(query.get("limit")) : undefined,
    timeZone: context.shopRow.timezone,
    direction: query.get("direction") === "desc" ? "desc" : undefined,
  });

  return {
    bookings: rows.map((row) =>
      mapBooking(
        row,
        context.shopRow,
        context.settings,
        context.staffNames.get(row.staff_id) ?? null,
      ),
    ),
    nextCursor,
  };
}

async function todayBookings(shopId: string): Promise<TodayResponse> {
  const [membership, context] = await Promise.all([
    loadMembership(shopId),
    loadContext(shopId),
  ]);
  const today = localDateOf(new Date(), context.shopRow.timezone);
  const { rows } = await listBookingRows(shopId, {
    from: today,
    to: today,
    limit: 200,
    timeZone: context.shopRow.timezone,
    staffId:
      membership.role === "staff"
        ? membership.staffId ?? undefined
        : undefined,
  });
  return {
    bookings: rows.map((row) =>
      mapBooking(
        row,
        context.shopRow,
        context.settings,
        context.staffNames.get(row.staff_id) ?? null,
      ),
    ),
  };
}

async function shopAccounts(
  shopId: string,
  from: string,
  to: string,
): Promise<AccountsResponse> {
  const { membership, shopRow } = await loadShopBundle(shopId);
  if (membership.role !== "owner") {
    throw new ApiError(403, "forbidden", "Only the owner can view accounts.");
  }
  const timeZone = shopRow.timezone as string;

  const { data, error } = await (await client())
    .from("bookings")
    .select(
      "id,reference,completed_at,service_name,staff_id,customer_name,charge_cents,tip_cents,payment_method",
    )
    .eq("shop_id", shopId)
    .eq("status", "completed")
    .gte("completed_at", startOfLocalDayUtc(from, timeZone).toISOString())
    .lt("completed_at", endOfLocalDayUtc(to, timeZone).toISOString())
    .order("completed_at", { ascending: false })
    .limit(1000);
  if (error) raise(error);
  const rows = (data ?? []) as AnyRow[];

  const staffIds = [
    ...new Set(rows.map((row) => row.staff_id).filter(Boolean)),
  ] as string[];
  const names = new Map<string, string>();
  if (staffIds.length > 0) {
    const { data: staffRows } = await (await client())
      .from("staff")
      .select("id,display_name")
      .in("id", staffIds);
    for (const person of (staffRows ?? []) as AnyRow[]) {
      names.set(person.id, person.display_name);
    }
  }

  return {
    from,
    to,
    currency: ((shopRow as AnyRow).currency as string) ?? "LKR",
    entries: rows.map((row) => {
      const charge = num(row.charge_cents);
      const tip = num(row.tip_cents ?? 0);
      return {
        id: row.id,
        reference: row.reference,
        completedAt: mustIso(row.completed_at),
        serviceName: row.service_name,
        staffId: row.staff_id ?? null,
        staffName: row.staff_id ? (names.get(row.staff_id) ?? null) : null,
        customerName: row.customer_name,
        chargeCents: charge,
        tipCents: tip,
        totalCents: charge + tip,
        paymentMethod: row.payment_method ?? null,
      };
    }),
  };
}

async function shopStats(
  shopId: string,
  range: ShopStatsRecord["range"],
): Promise<StatsResponse> {
  const { data: shopRow, error } = await (await client())
    .from("shops")
    .select("timezone")
    .eq("id", shopId)
    .maybeSingle();
  if (error) raise(error);
  if (!shopRow) notFound();
  const timeZone = (shopRow as AnyRow).timezone as string;
  const today = localDateOf(new Date(), timeZone);

  let from = today;
  let to = today;
  if (range === "week") {
    from = addLocalDays(today, 1 - isoWeekdayOf(today));
  } else if (range === "month") {
    from = `${today.slice(0, 8)}01`;
  }

  const { data, error: bookingsError } = await (await client())
    .from("bookings")
    .select("status,total_cents,charge_cents,tip_cents")
    .eq("shop_id", shopId)
    .gte("starts_at", startOfLocalDayUtc(from, timeZone).toISOString())
    .lt("starts_at", endOfLocalDayUtc(to, timeZone).toISOString());
  if (bookingsError) raise(bookingsError);

  const counts = new Map<string, number>();
  let revenue = 0;
  for (const row of (data ?? []) as AnyRow[]) {
    counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
    if (row.status === "completed") {
      revenue += num(row.charge_cents ?? row.total_cents) + num(row.tip_cents ?? 0);
    }
  }
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);

  return {
    stats: {
      range,
      from,
      to,
      total,
      pending: counts.get("pending") ?? 0,
      confirmed: counts.get("confirmed") ?? 0,
      arrived: counts.get("arrived") ?? 0,
      inProgress: counts.get("in_progress") ?? 0,
      completed: counts.get("completed") ?? 0,
      cancelled: counts.get("cancelled") ?? 0,
      rejected: counts.get("rejected") ?? 0,
      noShow: counts.get("no_show") ?? 0,
      collectedRevenueCents: revenue,
    },
  };
}

async function loadCustomerBookingCounts(
  shopId: string,
): Promise<Map<string, number>> {
  const { data, error } = await (await client()).rpc("shop_customer_booking_counts", {
    p_shop_id: shopId,
  });
  if (!error) {
    const counts = new Map<string, number>();
    for (const row of (data ?? []) as AnyRow[]) {
      counts.set(row.customer_id, Number(row.booking_count));
    }
    return counts;
  }
  if (!isMissingRpc(error)) raise(error);

  const fallback = await (await client())
    .from("bookings")
    .select("customer_id")
    .eq("shop_id", shopId);
  if (fallback.error) raise(fallback.error);
  const counts = new Map<string, number>();
  for (const row of (fallback.data ?? []) as AnyRow[]) {
    counts.set(row.customer_id, (counts.get(row.customer_id) ?? 0) + 1);
  }
  return counts;
}

async function listCustomers(shopId: string, q: string): Promise<CustomersResponse> {
  const [customersRes, counts] = await Promise.all([
    (await client())
      .from("customers")
      .select("*")
      .eq("shop_id", shopId)
      .not("phone_e164", "like", "walkin:%")
      .order("last_booking_at", { ascending: false, nullsFirst: false })
      .limit(500),
    loadCustomerBookingCounts(shopId),
  ]);
  if (customersRes.error) raise(customersRes.error);

  const search = q.trim().toLowerCase();
  const customers = ((customersRes.data ?? []) as AnyRow[])
    .filter(
      (row) =>
        !search ||
        (row.full_name ?? "").toLowerCase().includes(search) ||
        (row.phone_e164 ?? "").toLowerCase().includes(search),
    )
    .slice(0, 50)
    .map((row) => mapCustomer(row, counts.get(row.id) ?? 0));
  return { customers };
}

async function customerDetail(
  shopId: string,
  customerId: string,
): Promise<CustomerDetailResponse> {
  const [customerRes, bookingsRes, context] = await Promise.all([
    (await client())
      .from("customers")
      .select("*")
      .eq("shop_id", shopId)
      .eq("id", customerId)
      .maybeSingle(),
    (await client())
      .from("bookings")
      .select("*")
      .eq("shop_id", shopId)
      .eq("customer_id", customerId)
      .order("starts_at", { ascending: false })
      .limit(100),
    loadContext(shopId),
  ]);
  const error = customerRes.error ?? bookingsRes.error;
  if (error) raise(error);
  if (!customerRes.data) notFound("Customer not found.");

  const rows = (bookingsRes.data ?? []) as AnyRow[];
  return {
    customer: mapCustomer(customerRes.data as AnyRow, rows.length),
    bookings: rows.map((row) =>
      mapBooking(
        row,
        context.shopRow,
        context.settings,
        context.staffNames.get(row.staff_id) ?? null,
      ),
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Admin endpoints                                                    */
/* ------------------------------------------------------------------ */

async function adminShops(query: URLSearchParams): Promise<AdminShopsResponse> {
  let request = (await client())
    .from("shops")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(query.get("limit") ?? 50) || 50, 100));

  const status = query.get("status");
  if (status) request = request.eq("status", status);
  const search = (query.get("q") ?? "").replace(/[%,()"]/g, " ").trim();
  if (search) request = request.or(`name.ilike.%${search}%,slug.ilike.%${search}%`);

  const { data, error } = await request;
  if (error) raise(error);
  const shopRows = (data ?? []) as AnyRow[];
  const ids = shopRows.map((row) => row.id);

  const [settingsRes, countsRes, owners] = await Promise.all([
    ids.length
      ? (await client()).from("shop_settings").select("*").in("shop_id", ids)
      : Promise.resolve({ data: [], error: null } as QueryResult),
    ids.length
      ? (await client()).from("bookings").select("shop_id").in("shop_id", ids)
      : Promise.resolve({ data: [], error: null } as QueryResult),
    ownersForShops(ids),
  ]);
  const loadError = settingsRes.error ?? countsRes.error;
  if (loadError) raise(loadError);

  const settingsById = new Map(
    ((settingsRes.data ?? []) as AnyRow[]).map((row) => [row.shop_id, row]),
  );
  const countByShop = new Map<string, number>();
  for (const row of (countsRes.data ?? []) as AnyRow[]) {
    countByShop.set(row.shop_id, (countByShop.get(row.shop_id) ?? 0) + 1);
  }

  const shops: AdminShopRecord[] = shopRows.map((row) => ({
    shop: mapShop(row),
    settings: mapSettings(
      settingsById.get(row.id) ?? { shop_id: row.id, updated_at: row.updated_at },
    ),
    ownerEmail: owners.get(row.id)?.email ?? null,
    ownerName: owners.get(row.id)?.name ?? null,
    bookingCount: countByShop.get(row.id) ?? 0,
  }));
  return { shops };
}

async function adminShop(shopId: string): Promise<AdminShopResponse> {
  const [shopRes, settingsRes, owners, bookingsRes, staffRes] = await Promise.all([
    (await client()).from("shops").select("*").eq("id", shopId).maybeSingle(),
    (await client())
      .from("shop_settings")
      .select("*")
      .eq("shop_id", shopId)
      .maybeSingle(),
    ownersForShops([shopId]),
    (await client()).from("bookings").select("status,starts_at,source").eq("shop_id", shopId),
    (await client()).from("staff").select("id").eq("shop_id", shopId),
  ]);
  const error =
    shopRes.error ?? settingsRes.error ?? bookingsRes.error ?? staffRes.error;
  if (error) raise(error);
  if (!shopRes.data || !settingsRes.data) notFound();

  const bookings = (bookingsRes.data ?? []) as AnyRow[];
  const upcoming = bookings.filter(
    (row) =>
      new Date(row.starts_at).getTime() >= Date.now() &&
      (row.status === "pending" || row.status === "confirmed"),
  ).length;

  let appointmentCount = 0;
  let appointmentCompleted = 0;
  let walkInCount = 0;
  let walkInCompleted = 0;
  for (const row of bookings) {
    const isAppointment = row.source === "online";
    const isWalkIn = row.source === "walk_in" || row.source === "manual";
    const isCompleted = row.status === "completed";
    if (isAppointment) {
      appointmentCount++;
      if (isCompleted) appointmentCompleted++;
    }
    if (isWalkIn) {
      walkInCount++;
      if (isCompleted) walkInCompleted++;
    }
  }

  return {
    shop: mapShop(shopRes.data as AnyRow),
    settings: mapSettings(settingsRes.data as AnyRow),
    ownerEmail: owners.get(shopId)?.email ?? null,
    ownerName: owners.get(shopId)?.name ?? null,
    bookingCount: bookings.length,
    upcomingCount: upcoming,
    staffCount: (staffRes.data ?? []).length,
    appointmentCount,
    appointmentCompleted,
    walkInCount,
    walkInCompleted,
  };
}

async function adminBookings(
  query: URLSearchParams,
): Promise<BookingsResponse> {
  const limit = Math.min(Number(query.get("limit") ?? 100) || 100, 200);
  let request = (await client())
    .from("bookings")
    .select("*")
    .order("starts_at", { ascending: true })
    .limit(limit);

  const shopId = query.get("shopId");
  if (shopId) request = request.eq("shop_id", shopId);
  const from = query.get("from");
  if (from) request = request.gte("starts_at", from);
  const to = query.get("to");
  if (to) request = request.lt("starts_at", to);
  const status = query.get("status");
  if (status) request = request.eq("status", status);

  const { data, error } = await request;
  if (error) raise(error);
  const rows = (data ?? []) as AnyRow[];
  if (rows.length === 0) return { bookings: [], nextCursor: null };

  const shopIds = [...new Set(rows.map((row) => row.shop_id as string))];
  const [shopsRes, settingsRes, staffRes] = await Promise.all([
    (await client()).from("shops").select("*").in("id", shopIds),
    (await client()).from("shop_settings").select("*").in("shop_id", shopIds),
    (await client()).from("staff").select("id,display_name").in("shop_id", shopIds),
  ]);
  const loadError = shopsRes.error ?? settingsRes.error ?? staffRes.error;
  if (loadError) raise(loadError);

  const shopById = new Map(
    ((shopsRes.data ?? []) as AnyRow[]).map((row) => [row.id, row]),
  );
  const settingsById = new Map(
    ((settingsRes.data ?? []) as AnyRow[]).map((row) => [row.shop_id, row]),
  );
  const staffName = new Map(
    ((staffRes.data ?? []) as AnyRow[]).map((row) => [row.id, row.display_name]),
  );

  return {
    bookings: rows.map((row) => {
      const shopRow = shopById.get(row.shop_id);
      const settings = settingsById.get(row.shop_id);
      if (!shopRow || !settings) raise({ message: "Shop data is unavailable." });
      return mapBooking(
        row,
        shopRow as AnyRow,
        settings,
        staffName.get(row.staff_id) ?? null,
      );
    }),
    nextCursor: null,
  };
}

async function adminStats(): Promise<AdminStatsResponse> {
  const timeZone = "Asia/Colombo";
  const today = localDateOf(new Date(), timeZone);
  const dayStart = startOfLocalDayUtc(today, timeZone).toISOString();
  const dayEnd = endOfLocalDayUtc(today, timeZone).toISOString();

  const [shopsRes, todayRes, upcomingRes] = await Promise.all([
    (await client()).from("shops").select("status"),
    (await client())
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .gte("starts_at", dayStart)
      .lt("starts_at", dayEnd),
    (await client())
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .gte("starts_at", dayEnd)
      .in("status", ["pending", "confirmed"]),
  ]);
  const error = shopsRes.error ?? todayRes.error ?? upcomingRes.error;
  if (error) raise(error);

  const byStatus = new Map<string, number>();
  for (const row of (shopsRes.data ?? []) as AnyRow[]) {
    byStatus.set(row.status, (byStatus.get(row.status) ?? 0) + 1);
  }
  const activeShops = byStatus.get("active") ?? 0;
  const suspendedShops = byStatus.get("suspended") ?? 0;
  const pendingShops = byStatus.get("pending") ?? 0;

  return {
    stats: {
      shops: activeShops + suspendedShops + pendingShops,
      activeShops,
      suspendedShops,
      pendingShops,
      bookingsToday: todayRes.count ?? 0,
      bookingsUpcoming: upcomingRes.count ?? 0,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Request router                                                     */
/* ------------------------------------------------------------------ */

async function shopRequest<T>(
  method: string,
  parts: string[],
  query: URLSearchParams,
  body: AnyRow | undefined,
): Promise<T> {
  /* POST /shops — self-service onboarding request. */
  if (parts.length === 1 && method === "POST") {
    const data = (await rpc("self_create_shop", {
      p_name: body?.name,
      p_slug: body?.slug,
      p_timezone: body?.timezone ?? "Asia/Colombo",
    })) as { shopId: string; slug: string; status: string };
    return data as T;
  }

  const shopId = parts[1];
  if (!shopId) notFound();
  const rest = parts.slice(2);

  if (rest.length === 0) {
    if (method === "GET") return (await shopHome(shopId)) as T;
    if (method === "PATCH") {
      const { data, error } = await (await client())
        .from("shops")
        .update(shopProfileValues(body ?? {}))
        .eq("id", shopId)
        .select("*")
        .maybeSingle();
      if (error) raise(error);
      if (!data) notFound();
      invalidateShopBundle(shopId);
      return { shop: mapShop(data as AnyRow) } as T;
    }
  }

  switch (rest[0]) {
    case "services": {
      if (rest.length === 1 && method === "GET") {
        return (await listServices(shopId)) as T;
      }
      if (rest.length === 1 && method === "POST") {
        const { data, error } = await (await client())
          .from("services")
          .insert({
            shop_id: shopId,
            name: body?.name,
            description: body?.description ?? null,
            duration_minutes: body?.durationMinutes,
            price_cents: body?.priceCents,
            appointment_fee_cents: body?.appointmentFeeCents ?? null,
            is_active: body?.isActive ?? true,
          })
          .select("*")
          .single();
        if (error) raise(error);
        return { service: mapService(data as AnyRow) } as T;
      }
      const serviceId = rest[1];
      if (serviceId && method === "PATCH") {
        const values: AnyRow = { updated_at: new Date().toISOString() };
        for (const key of [
          "name",
          "description",
          "durationMinutes",
          "priceCents",
          "appointmentFeeCents",
          "isActive",
          "sortOrder",
        ]) {
          if (body && body[key] !== undefined) {
            values[
              key.replace(/[A-Z]/g, (letter: string) => `_${letter.toLowerCase()}`)
            ] = body[key];
          }
        }
        const { data, error } = await (await client())
          .from("services")
          .update(values)
          .eq("shop_id", shopId)
          .eq("id", serviceId)
          .select("*")
          .maybeSingle();
        if (error) raise(error);
        if (!data) notFound("Service not found.");
        return { service: mapService(data as AnyRow) } as T;
      }
      if (serviceId && method === "DELETE") {
        const usage = await (await client())
          .from("bookings")
          .select("id", { count: "exact", head: true })
          .eq("shop_id", shopId)
          .eq("service_id", serviceId);
        if (usage.error) raise(usage.error);
        if ((usage.count ?? 0) > 0) {
          const updated = await (await client())
            .from("services")
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq("shop_id", shopId)
            .eq("id", serviceId);
          if (updated.error) raise(updated.error);
          return { ok: true, deactivated: true } as T;
        }
        const removed = await (await client())
          .from("services")
          .delete()
          .eq("shop_id", shopId)
          .eq("id", serviceId);
        if (removed.error) raise(removed.error);
        return { ok: true, deactivated: false } as T;
      }
      break;
    }

    case "staff": {
      if (rest.length === 1 && method === "GET") {
        return (await listStaff(shopId)) as T;
      }
      if (rest.length === 1 && method === "POST") {
        const { data, error } = await (await client())
          .from("staff")
          .insert({
            shop_id: shopId,
            display_name: body?.displayName,
            photo_url: body?.photoUrl ?? null,
            is_active: body?.isActive ?? true,
            sort_order: body?.sortOrder ?? 0,
          })
          .select("*")
          .single();
        if (error) raise(error);
        const staffId = (data as AnyRow).id;
        await replaceStaffServices(shopId, staffId, body?.serviceIds ?? []);
        invalidateShopBundle(shopId);
        return { staff: await staffWithServices(shopId, staffId) } as T;
      }
      const staffId = rest[1];
      if (staffId && rest[2] === "services" && method === "PUT") {
        await replaceStaffServices(shopId, staffId, body?.serviceIds ?? []);
        invalidateShopBundle(shopId);
        return { staff: await staffWithServices(shopId, staffId) } as T;
      }
      if (staffId && method === "PATCH") {
        const values: AnyRow = {};
        if (body) {
          if (body.displayName !== undefined) values.display_name = body.displayName;
          if (body.photoUrl !== undefined) values.photo_url = body.photoUrl;
          if (body.isActive !== undefined) values.is_active = body.isActive;
          if (body.sortOrder !== undefined) values.sort_order = body.sortOrder;
        }
        const { data, error } = await (await client())
          .from("staff")
          .update(values)
          .eq("shop_id", shopId)
          .eq("id", staffId)
          .select("*")
          .maybeSingle();
        if (error) raise(error);
        if (!data) notFound("Barber not found.");
        if (body?.serviceIds !== undefined) {
          await replaceStaffServices(shopId, staffId, body.serviceIds);
        }
        invalidateShopBundle(shopId);
        return { staff: await staffWithServices(shopId, staffId) } as T;
      }
      break;
    }

    case "working-hours": {
      if (method === "GET") {
        return (await workingHours(shopId, query.get("staffId") ?? undefined)) as T;
      }
      if (method === "PUT") {
        return (await saveWorkingHours(shopId, body ?? {})) as T;
      }
      break;
    }

    case "closures": {
      if (rest.length === 1 && method === "GET") {
        const { data, error } = await (await client())
          .from("shop_closures")
          .select("*")
          .eq("shop_id", shopId)
          .order("starts_on");
        if (error) raise(error);
        return {
          closures: ((data ?? []) as AnyRow[]).map(mapClosure),
        } as ClosuresResponse as T;
      }
      if (rest.length === 1 && method === "POST") {
        const { data, error } = await (await client())
          .from("shop_closures")
          .insert({
            shop_id: shopId,
            staff_id: body?.staffId ?? null,
            starts_on: body?.startsOn,
            ends_on: body?.endsOn,
            reason: body?.reason ?? null,
          })
          .select("*")
          .single();
        if (error) raise(error);
        return { closure: mapClosure(data as AnyRow) } as T;
      }
      if (rest[1] && method === "DELETE") {
        const { error } = await (await client())
          .from("shop_closures")
          .delete()
          .eq("shop_id", shopId)
          .eq("id", rest[1]);
        if (error) raise(error);
        return { ok: true } as T;
      }
      break;
    }

    case "time-blocks": {
      if (rest.length === 1 && method === "GET") {
        const { membership, shopRow } = await loadShopBundle(shopId);
        const timeZone = (shopRow.timezone as string) ?? "Asia/Colombo";
        const from = query.get("from")
          ? startOfLocalDayUtc(query.get("from") as string, timeZone)
          : new Date();
        const to = query.get("to")
          ? endOfLocalDayUtc(query.get("to") as string, timeZone)
          : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

        const staffId =
          membership.role === "staff"
            ? membership.staffId ?? undefined
            : query.get("staffId") ?? undefined;

        let request = (await client())
          .from("time_blocks")
          .select("*")
          .eq("shop_id", shopId)
          .gte("ends_at", from.toISOString())
          .lte("starts_at", to.toISOString());
        if (staffId) request = request.eq("staff_id", staffId);
        const { data, error } = await request.order("starts_at");
        if (error) raise(error);
        return {
          timeBlocks: ((data ?? []) as AnyRow[]).map(mapTimeBlock),
        } as TimeBlocksResponse as T;
      }
      if (rest.length === 1 && method === "POST") {
        const { data: auth } = await (await client()).auth.getSession();
        const { data, error } = await (await client())
          .from("time_blocks")
          .insert({
            shop_id: shopId,
            staff_id: body?.staffId,
            starts_at: body?.startsAt,
            ends_at: body?.endsAt,
            reason: body?.reason ?? null,
            created_by: auth.session?.user.id ?? null,
          })
          .select("*")
          .single();
        if (error) raise(error);
        return { timeBlock: mapTimeBlock(data as AnyRow) } as T;
      }
      if (rest[1] && method === "DELETE") {
        const { error } = await (await client())
          .from("time_blocks")
          .delete()
          .eq("shop_id", shopId)
          .eq("id", rest[1]);
        if (error) raise(error);
        return { ok: true } as T;
      }
      break;
    }

    case "accounts": {
      if (rest.length === 1 && method === "GET") {
        const from = query.get("from");
        const to = query.get("to");
        if (!from || !to) {
          throw new ApiError(422, "validation_error", "Choose a date range.");
        }
        return (await shopAccounts(shopId, from, to)) as T;
      }
      break;
    }

    case "bookings": {
      if (rest[1] === "today" && method === "GET") {
        return (await todayBookings(shopId)) as T;
      }
      if (rest.length === 1 && method === "GET") {
        return (await shopBookings(shopId, query)) as T;
      }
      if (rest.length === 1 && method === "POST") {
        let phone: string | null = null;
        if (body?.customerPhone) {
          phone = normalizeSriLankanPhone(body.customerPhone);
          if (!phone) {
            throw new ApiError(
              422,
              "validation_error",
              "Enter a valid Sri Lankan phone number.",
            );
          }
        }
        const startsAt =
          body?.now === true
            ? new Date().toISOString()
            : new Date(body?.startsAt as string).toISOString();
        return (await rpc("shop_create_booking", {
          p_shop_id: shopId,
          p_service_id: body?.serviceId,
          p_staff_id: body?.staffId,
          p_starts_at: startsAt,
          p_customer_name: body?.customerName,
          p_customer_phone: phone,
          p_note: body?.customerNote ?? null,
          p_now: body?.now === true,
        })) as T;
      }
      if (rest[2] === "reschedule" && method === "POST") {
        return (await rpc("shop_reschedule_booking", {
          p_booking_id: rest[1],
          p_starts_at: new Date(body?.startsAt as string).toISOString(),
          p_staff_id: body?.staffId ?? null,
        })) as T;
      }
      if (rest[2] === "status" && method === "PATCH") {
        return (await rpc("shop_update_booking_status", {
          p_booking_id: rest[1],
          p_to: body?.to,
          p_reason: body?.reason ?? null,
          p_charge_cents: body?.chargeCents ?? null,
          p_tip_cents: body?.tipCents ?? 0,
          p_payment_method: body?.paymentMethod ?? null,
        })) as T;
      }
      break;
    }

    case "customers": {
      if (rest.length === 1 && method === "GET") {
        return (await listCustomers(shopId, query.get("q") ?? "")) as T;
      }
      if (rest[1] && method === "GET") {
        return (await customerDetail(shopId, rest[1])) as T;
      }
      break;
    }

    case "stats": {
      const rangeParam = query.get("range");
      const range =
        rangeParam === "week" || rangeParam === "month" ? rangeParam : "today";
      return (await shopStats(shopId, range)) as T;
    }

    case "settings": {
      if (method === "GET") {
        const { data, error } = await (await client())
          .from("shop_settings")
          .select("*")
          .eq("shop_id", shopId)
          .maybeSingle();
        if (error) raise(error);
        if (!data) notFound();
        return { settings: mapSettings(data as AnyRow) } as T;
      }
      if (method === "PATCH") {
        const { data, error } = await (await client())
          .from("shop_settings")
          .update(settingsValues(body ?? {}))
          .eq("shop_id", shopId)
          .select("*")
          .maybeSingle();
        if (error) raise(error);
        if (!data) notFound();
        invalidateShopBundle(shopId);
        return { settings: mapSettings(data as AnyRow) } as T;
      }
      break;
    }
  }

  throw new ApiError(404, "not_found", `No static route for ${method} /shops.`);
}

async function adminRequest<T>(
  method: string,
  parts: string[],
  query: URLSearchParams,
  body: AnyRow | undefined,
): Promise<T> {
  if (parts[1] === "stats" && method === "GET") {
    return (await adminStats()) as T;
  }

  if (parts[1] === "bookings") {
    if (parts.length === 2 && method === "GET") {
      return (await adminBookings(query)) as T;
    }
    const bookingId = parts[2];
    if (bookingId && parts[3] === "status" && method === "PATCH") {
      return (await rpc("shop_update_booking_status", {
        p_booking_id: bookingId,
        p_to: body?.to,
        p_reason: body?.reason ?? null,
        p_charge_cents: body?.chargeCents ?? null,
        p_tip_cents: body?.tipCents ?? 0,
        p_payment_method: body?.paymentMethod ?? null,
      })) as T;
    }
    if (bookingId && parts[3] === "reschedule" && method === "POST") {
      return (await rpc("shop_reschedule_booking", {
        p_booking_id: bookingId,
        p_starts_at: new Date(body?.startsAt as string).toISOString(),
        p_staff_id: body?.staffId ?? null,
      })) as T;
    }
  }

  if (parts[1] === "shops") {
    if (parts.length === 2 && method === "GET") {
      return (await adminShops(query)) as T;
    }
    if (parts.length === 2 && method === "POST") {
      return (await rpc("admin_create_shop", {
        p_name: body?.name,
        p_slug: body?.slug,
        p_owner_email: body?.ownerEmail,
        p_timezone: body?.timezone ?? "Asia/Colombo",
        p_currency: body?.currency ?? "LKR",
        p_phone: body?.phone ?? null,
        p_city: body?.city ?? null,
        p_address_line: body?.addressLine ?? null,
        p_fee_cents: body?.appointmentFeeCents ?? 0,
      })) as T;
    }

    const shopId = parts[2];
    if (shopId && parts.length === 3 && method === "GET") {
      return (await adminShop(shopId)) as T;
    }
    if (shopId && parts[3] === "status" && method === "PATCH") {
      const status = body?.status;
      const { data, error } = await (await client())
        .from("shops")
        .update({
          status,
          suspended_at: status === "suspended" ? new Date().toISOString() : null,
          suspended_reason:
            status === "suspended" ? (body?.reason ?? null) : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", shopId)
        .select("*")
        .maybeSingle();
      if (error) raise(error);
      if (!data) notFound();
      invalidateShopBundle(shopId);
      return { shop: mapShop(data as AnyRow) } as T;
    }
    if (shopId && parts[3] === "settings" && method === "PATCH") {
      const { data, error } = await (await client())
        .from("shop_settings")
        .update(settingsValues(body ?? {}))
        .eq("shop_id", shopId)
        .select("*")
        .maybeSingle();
      if (error) raise(error);
      if (!data) notFound();
      invalidateShopBundle(shopId);
      return { settings: mapSettings(data as AnyRow) } as T;
    }
    if (shopId && parts[3] === "photo" && method === "PATCH") {
      const { data, error } = await (await client())
        .from("shops")
        .update({
          logo_url: body?.logoUrl ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", shopId)
        .select("*")
        .maybeSingle();
      if (error) raise(error);
      if (!data) notFound();
      invalidateShopBundle(shopId);
      return { shop: mapShop(data as AnyRow) } as T;
    }
  }

  throw new ApiError(404, "not_found", `No static route for ${method} /admin.`);
}

/**
 * Handles the dashboard/admin REST paths used by the web app when the build
 * runs without an API server. Public browsing and booking use public-api.ts.
 */
export async function staticApiRequest<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const [rawPath, rawQuery = ""] = path.split("?");
  const parts = rawPath.split("/").filter(Boolean);
  const query = new URLSearchParams(rawQuery);
  const payload = (body ?? undefined) as AnyRow | undefined;

  if (parts[0] === "admin") {
    return adminRequest<T>(method, parts, query, payload);
  }
  if (parts[0] === "shops") {
    return shopRequest<T>(method, parts, query, payload);
  }
  throw new ApiError(404, "not_found", `No static route for ${method} ${path}.`);
}
