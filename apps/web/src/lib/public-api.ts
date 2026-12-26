import {
  addLocalDays,
  endOfLocalDayUtc,
  generateSlots,
  localDateOf,
  normalizeSriLankanPhone,
  startOfLocalDayUtc,
  type BarberAvailability,
  type DailyWindow,
} from "@barberbook/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { api, ApiError } from "./api";
import { staticSupabaseMode, getSupabase } from "./supabase";
import type { BookingStatus } from "@barberbook/shared";
import type {
  AvailabilityDaysResponse,
  AvailabilityResponse,
  BookingCreateResponse,
  BookingResponse,
  LookupResponse,
  PhoneLookupItem,
  PhoneLookupResponse,
  PublicQueueStatus,
  PublicShopResponse,
  PublicShopSummary,
  PublicWalkInStatus,
  ShopDirectoryResponse,
  WalkInJoinResponse,
} from "../types";

/**
 * GitHub Pages has no server, so the hosted build reads the public catalogue
 * straight from Supabase (RLS-limited) and writes bookings through
 * SECURITY DEFINER functions. Cloudflare/local builds keep using the API.
 */
export { staticSupabaseMode };

type ShopRow = {
  id: string;
  slug: string;
  name: string;
  status: "pending" | "active" | "suspended";
  description: string | null;
  logo_url: string | null;
  accent_color: string | null;
  address_line: string | null;
  city: string | null;
  latitude: string | null;
  longitude: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  timezone: string;
  currency: string;
};

type SettingsRow = {
  shop_id: string;
  booking_mode: "auto" | "approval";
  slot_interval_minutes: number;
  min_notice_minutes: number;
  max_advance_days: number;
  buffer_minutes: number;
  appointment_fee_cents: number;
  fee_policy: "unspecified" | "refundable" | "non_refundable" | "custom";
  fee_policy_text: string | null;
  allow_customer_cancel: boolean;
  cancel_cutoff_minutes: number;
  allow_customer_reschedule: boolean;
  reschedule_cutoff_minutes: number;
  allow_walk_ins: boolean | null;
};

type ServiceRow = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  appointment_fee_cents: number | null;
  sort_order: number;
};

type StaffRow = {
  id: string;
  display_name: string;
  photo_url: string | null;
  sort_order: number;
};

type HoursRow = {
  staff_id: string | null;
  weekday: number;
  start_minute: number;
  end_minute: number;
};

async function client(): Promise<SupabaseClient> {
  const supabase = await getSupabase();
  if (!supabase) {
    throw new ApiError(
      500,
      "internal_error",
      "Supabase is not configured for this build.",
    );
  }
  return supabase;
}

function mapRpcError(data: unknown): ApiError | null {
  const error = (data as { error?: { code?: string; message?: string } } | null)
    ?.error;
  if (!error) return null;
  const status =
    error.code === "not_found"
      ? 404
      : error.code === "slot_unavailable" ||
          error.code === "conflict" ||
          error.code === "shop_suspended" ||
          error.code === "booking_limit_reached"
        ? 409
        : 400;
  return new ApiError(
    status,
    error.code ?? "internal_error",
    error.message ?? "Something went wrong. Please try again.",
  );
}

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await (await client()).rpc(name, args);
  if (error) {
    throw new ApiError(
      0,
      "network_error",
      "We could not reach the server. Check your connection and try again.",
    );
  }
  const mapped = mapRpcError(data);
  if (mapped) throw mapped;
  return data;
}

function randomToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

type ShopLinkRow = { staff_id: string; service_id: string };

type LoadedShop = {
  shop: PublicShopResponse["shop"];
  settings: {
    slotIntervalMinutes: number;
    minNoticeMinutes: number;
    maxAdvanceDays: number;
    bufferMinutes: number;
  };
};

type ShopBundlePayload = {
  shop?: ShopRow | null;
  settings?: SettingsRow | null;
  services?: ServiceRow[] | null;
  staff?: StaffRow[] | null;
  staff_services?: ShopLinkRow[] | null;
  working_hours?: HoursRow[] | null;
};

function assembleShop(
  shop: ShopRow,
  settings: SettingsRow,
  services: ServiceRow[],
  staff: StaffRow[],
  links: ShopLinkRow[],
  hours: HoursRow[],
): LoadedShop {
  const activeStaffIds = new Set(staff.map((row) => row.id));
  const serviceStaff = new Map<string, string[]>();
  for (const link of links) {
    if (!activeStaffIds.has(link.staff_id)) continue;
    const list = serviceStaff.get(link.service_id) ?? [];
    list.push(link.staff_id);
    serviceStaff.set(link.service_id, list);
  }

  const shopPayload: PublicShopResponse["shop"] = {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    description: shop.description,
    logoUrl: shop.logo_url,
    accentColor: shop.accent_color,
    addressLine: shop.address_line,
    city: shop.city,
    latitude: shop.latitude === null ? null : Number(shop.latitude),
    longitude: shop.longitude === null ? null : Number(shop.longitude),
    phone: shop.phone,
    whatsappNumber: shop.whatsapp_number,
    timezone: shop.timezone,
    currency: shop.currency,
    status: shop.status,
    bookingMode: settings.booking_mode,
    feePolicy: settings.fee_policy,
    feePolicyText: settings.fee_policy_text,
    appointmentFeeCents: settings.appointment_fee_cents,
    slotIntervalMinutes: settings.slot_interval_minutes,
    minNoticeMinutes: settings.min_notice_minutes,
    maxAdvanceDays: settings.max_advance_days,
    bufferMinutes: settings.buffer_minutes,
    allowCustomerCancel: settings.allow_customer_cancel,
    cancelCutoffMinutes: settings.cancel_cutoff_minutes,
    allowCustomerReschedule: settings.allow_customer_reschedule,
    rescheduleCutoffMinutes: settings.reschedule_cutoff_minutes,
    allowWalkIns:
      settings.allow_walk_ins === null || settings.allow_walk_ins === undefined
        ? true
        : Boolean(settings.allow_walk_ins),
    services: services.map((service) => {
      const fee =
        service.appointment_fee_cents ?? settings.appointment_fee_cents;
      return {
        id: service.id,
        name: service.name,
        description: service.description,
        durationMinutes: service.duration_minutes,
        priceCents: service.price_cents,
        appointmentFeeCents: fee,
        totalCents: service.price_cents + fee,
        sortOrder: service.sort_order,
        staffIds: (serviceStaff.get(service.id) ?? []).sort(),
      };
    }),
    staff: staff.map((barber) => ({
      id: barber.id,
      displayName: barber.display_name,
      photoUrl: barber.photo_url,
      sortOrder: barber.sort_order,
    })),
    workingHours: hours.map((row) => ({
      weekday: row.weekday,
      startMinute: row.start_minute,
      endMinute: row.end_minute,
    })),
  };

  return {
    shop: shopPayload,
    settings: {
      slotIntervalMinutes: settings.slot_interval_minutes,
      minNoticeMinutes: settings.min_notice_minutes,
      maxAdvanceDays: settings.max_advance_days,
      bufferMinutes: settings.buffer_minutes,
    },
  };
}

async function loadShop(slug: string): Promise<LoadedShop> {
  /* One SECURITY DEFINER round trip instead of the six RLS queries below.
   * Falls back to the query path when the RPC has not been deployed. */
  const { data: bundle } = await (await client()).rpc("public_shop", {
    p_slug: slug,
  });
  if (bundle) {
    const payload = bundle as ShopBundlePayload;
    if (!payload.shop || !payload.settings) {
      throw new ApiError(404, "not_found", "Shop not found.");
    }
    return assembleShop(
      payload.shop,
      payload.settings,
      payload.services ?? [],
      payload.staff ?? [],
      payload.staff_services ?? [],
      payload.working_hours ?? [],
    );
  }

  const { data: shop } = await (await client())
    .from("shops")
    .select("*")
    .eq("slug", slug)
    .neq("status", "pending")
    .maybeSingle<ShopRow>();
  if (!shop) throw new ApiError(404, "not_found", "Shop not found.");

  const [settingsRes, servicesRes, staffRes, linksRes, hoursRes] =
    await Promise.all([
      (await client())
        .from("shop_settings")
        .select("*")
        .eq("shop_id", shop.id)
        .maybeSingle<SettingsRow>(),
      (await client())
        .from("services")
        .select("*")
        .eq("shop_id", shop.id)
        .eq("is_active", true)
        .order("sort_order")
        .order("name")
        .returns<ServiceRow[]>(),
      (await client())
        .from("staff")
        .select("*")
        .eq("shop_id", shop.id)
        .eq("is_active", true)
        .order("sort_order")
        .order("display_name")
        .returns<StaffRow[]>(),
      (await client())
        .from("staff_services")
        .select("staff_id, service_id")
        .eq("shop_id", shop.id)
        .returns<ShopLinkRow[]>(),
      (await client())
        .from("working_hours")
        .select("staff_id, weekday, start_minute, end_minute")
        .eq("shop_id", shop.id)
        .is("staff_id", null)
        .order("weekday")
        .order("start_minute")
        .returns<HoursRow[]>(),
    ]);

  const settings = settingsRes.data;
  if (!settings) throw new ApiError(404, "not_found", "Shop not found.");

  return assembleShop(
    shop,
    settings,
    servicesRes.data ?? [],
    staffRes.data ?? [],
    linksRes.data ?? [],
    hoursRes.data ?? [],
  );
}

/**
 * The catalogue is read on every step of the booking flow (shop, day picker,
 * time picker). Caching the promise—not just the result—deduplicates those
 * simultaneous calls and saves two Supabase round trips per step. A short TTL
 * still lets owners' edits reach customers quickly.
 */
const SHOP_CACHE_TTL_MS = 15_000;
const shopCache = new Map<
  string,
  { startedAt: number; promise: ReturnType<typeof loadShop> }
>();

function loadShopCached(slug: string) {
  const hit = shopCache.get(slug);
  if (hit && Date.now() - hit.startedAt < SHOP_CACHE_TTL_MS) {
    return hit.promise;
  }
  const promise = loadShop(slug).catch((error: unknown) => {
    shopCache.delete(slug);
    throw error;
  });
  shopCache.set(slug, { startedAt: Date.now(), promise });
  return promise;
}

async function loadAvailabilityWindow(
  shopId: string,
  serviceId: string,
  from: Date,
  to: Date,
  fromDate: string,
  toDateExclusive: string,
  staffId: string | null | undefined,
) {
  const [
    serviceRes,
    linkRes,
    staffRes,
    hoursRes,
    closureRes,
    blockRes,
    busyRes,
  ] = await Promise.all([
    (await client())
      .from("services")
      .select("*")
      .eq("shop_id", shopId)
      .eq("id", serviceId)
      .eq("is_active", true)
      .maybeSingle<ServiceRow>(),
    (await client())
      .from("staff_services")
      .select("staff_id")
      .eq("shop_id", shopId)
      .eq("service_id", serviceId)
      .returns<Array<{ staff_id: string }>>(),
    // Fetch the shop's active barbers and all working hours up front so the
    // per-service barber list can be assembled without a second round trip.
    (await client())
      .from("staff")
      .select("id, sort_order, display_name")
      .eq("shop_id", shopId)
      .eq("is_active", true)
      .order("sort_order")
      .order("display_name")
      .returns<Array<{ id: string; sort_order: number; display_name: string }>>(),
    (await client())
      .from("working_hours")
      .select("staff_id, weekday, start_minute, end_minute")
      .eq("shop_id", shopId)
      .returns<HoursRow[]>(),
    (await client())
      .from("shop_closures")
      .select("staff_id, starts_on, ends_on")
      .eq("shop_id", shopId)
      .lt("starts_on", toDateExclusive)
      .gte("ends_on", fromDate)
      .returns<Array<{ staff_id: string | null; starts_on: string; ends_on: string }>>(),
    (await client())
      .from("time_blocks")
      .select("staff_id, starts_at, ends_at")
      .eq("shop_id", shopId)
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString())
      .returns<Array<{ staff_id: string; starts_at: string; ends_at: string }>>(),
    (await client()).rpc("public_busy_ranges", {
      p_shop_id: shopId,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
    }),
  ]);

  const service = serviceRes.data;
  if (!service) throw new ApiError(404, "not_found", "Service not found.");

  const emptyWindow = {
    service,
    barbers: [] as BarberAvailability[],
    empty: true,
    shopWindows: [] as DailyWindow[],
    closures: [] as Array<{ staffId: string | null }>,
    closuresRaw: [] as Array<{
      staff_id: string | null;
      starts_on: string;
      ends_on: string;
    }>,
    timeBlocks: [] as Array<{ staffId: string; startMs: number; endMs: number }>,
    bookings: [] as Array<{
      staffId: string;
      startMs: number;
      endMs: number;
      occupiesUntilMs: number;
    }>,
  };
  const linkedIds = (linkRes.data ?? []).map((row) => row.staff_id);
  if (linkedIds.length === 0) return emptyWindow;
  const wanted = staffId ? linkedIds.filter((id) => id === staffId) : linkedIds;
  if (wanted.length === 0) return emptyWindow;
  const wantedSet = new Set(wanted);

  const allHours = hoursRes.data ?? [];
  const ownByStaff = new Map<string, DailyWindow[]>();
  for (const row of allHours) {
    if (!row.staff_id || !wantedSet.has(row.staff_id)) continue;
    const list = ownByStaff.get(row.staff_id) ?? [];
    list.push({
      weekday: row.weekday,
      startMinute: row.start_minute,
      endMinute: row.end_minute,
    });
    ownByStaff.set(row.staff_id, list);
  }

  const barbers: BarberAvailability[] = (staffRes.data ?? [])
    .filter((row) => wantedSet.has(row.id))
    .map((row) => {
      const windows = ownByStaff.get(row.id) ?? [];
      return {
        id: row.id,
        sortOrder: row.sort_order,
        windows,
        hasOwnSchedule: windows.length > 0,
      };
    });

  const busy = (busyRes.data ?? []) as Array<{
    staff_id: string;
    starts_at: string;
    ends_at: string;
    occupies_until: string;
  }>;

  return {
    service,
    barbers,
    empty: false,
    shopWindows: allHours
      .filter((row) => row.staff_id === null)
      .map((row) => ({
        weekday: row.weekday,
        startMinute: row.start_minute,
        endMinute: row.end_minute,
      })),
    closures: (closureRes.data ?? []).map((row) => ({ staffId: row.staff_id })),
    closuresRaw: closureRes.data ?? [],
    timeBlocks: (blockRes.data ?? []).map((row) => ({
      staffId: row.staff_id,
      startMs: new Date(row.starts_at).getTime(),
      endMs: new Date(row.ends_at).getTime(),
    })),
    bookings: busy.map((row) => ({
      staffId: row.staff_id,
      startMs: new Date(row.starts_at).getTime(),
      endMs: new Date(row.ends_at).getTime(),
      occupiesUntilMs: new Date(row.occupies_until).getTime(),
    })),
  };
}

/**
 * Home search reads the directory on every keystroke (after a deferred
 * render). Shop rows only change when a shop is created, renamed or
 * suspended, so a short shared cache removes the Supabase round trip from
 * repeat keystrokes while still reflecting owner edits within half a minute.
 * Caching the promise also deduplicates calls that fire together.
 */
const DIRECTORY_CACHE_TTL_MS = 30_000;
let directoryCache:
  | { startedAt: number; promise: Promise<PublicShopSummary[]> }
  | null = null;

function loadDirectory(): Promise<PublicShopSummary[]> {
  if (
    directoryCache &&
    Date.now() - directoryCache.startedAt < DIRECTORY_CACHE_TTL_MS
  ) {
    return directoryCache.promise;
  }
  const promise = (async () => {
    const { data, error } = await (await client())
      .from("shops")
      .select(
        "id, slug, name, description, logo_url, address_line, city, phone, currency",
      )
      .eq("status", "active")
      .order("name")
      .limit(30)
      /* Network retries are handled by TanStack Query; the client's own
       * retry would keep the card skeletons on screen for ~30s. */
      .retry(false)
      .returns<
        Array<{
          id: string;
          slug: string;
          name: string;
          description: string | null;
          logo_url: string | null;
          address_line: string | null;
          city: string | null;
          phone: string | null;
          currency: string;
        }>
      >();
    if (error) {
      throw new ApiError(
        0,
        "network_error",
        "We could not load shops. Check your connection and try again.",
      );
    }
    return (data ?? []).map((shop) => ({
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      description: shop.description,
      logoUrl: shop.logo_url,
      addressLine: shop.address_line,
      city: shop.city,
      phone: shop.phone,
      currency: shop.currency,
    }));
  })().catch((error: unknown) => {
    directoryCache = null;
    throw error;
  });
  directoryCache = { startedAt: Date.now(), promise };
  return promise;
}

const supabasePublicApi = {
  async listShops(query: string): Promise<ShopDirectoryResponse> {
    const all = await loadDirectory();
    const search = query.trim().toLowerCase();
    const shops = all.filter(
      (shop) =>
        !search ||
        shop.name.toLowerCase().includes(search) ||
        (shop.city ?? "").toLowerCase().includes(search),
    );
    return { shops };
  },

  async getShop(slug: string): Promise<PublicShopResponse> {
    const { shop } = await loadShopCached(slug);
    return { shop };
  },

  async getQueue(slug: string): Promise<PublicQueueStatus> {
    return (await rpc("public_shop_queue", {
      p_slug: slug,
    })) as PublicQueueStatus;
  },

  async joinWalkIn(
    slug: string,
    input: {
      serviceId?: string | null;
      staffId?: string | null;
      customerName: string;
      customerPhone?: string;
    },
    idempotencyKey?: string,
  ): Promise<WalkInJoinResponse> {
    const rawPhone = input.customerPhone?.trim() ?? "";
    let phone: string;
    if (rawPhone) {
      const normalized = normalizeSriLankanPhone(rawPhone);
      if (!normalized) {
        throw new ApiError(
          422,
          "validation_error",
          "Enter a valid Sri Lankan phone number.",
        );
      }
      phone = normalized;
    } else {
      phone = `walkin:${crypto.randomUUID()}`;
    }
    const statusToken = randomToken(32);
    const tokenHash = await sha256Hex(statusToken);
    const result = (await rpc("create_public_walkin", {
      p_slug: slug,
      p_service_id: input.serviceId ?? null,
      p_staff_id: input.staffId ?? null,
      p_customer_name: input.customerName,
      p_customer_phone: phone,
      p_idempotency_key: idempotencyKey ?? null,
      p_token_hash: tokenHash,
    })) as {
      booking: WalkInJoinResponse["booking"];
      queue: PublicWalkInStatus;
      reused: boolean;
    };
    return { ...result, statusToken };
  },

  async getWalkInStatus(token: string): Promise<PublicWalkInStatus> {
    return (await rpc("public_walkin_status", {
      p_token_hash: await sha256Hex(token),
    })) as PublicWalkInStatus;
  },

  async getAvailability(
    slug: string,
    serviceId: string,
    date: string,
    staffId: string | null | undefined,
  ): Promise<AvailabilityResponse> {
    const { shop } = await loadShopCached(slug);
    const from = startOfLocalDayUtc(date, shop.timezone);
    const to = endOfLocalDayUtc(date, shop.timezone);
    const loaded = await loadAvailabilityWindow(
      shop.id,
      serviceId,
      from,
      to,
      date,
      addLocalDays(date, 1),
      staffId,
    );
    if (loaded.empty) {
      return { date, timeZone: shop.timezone, slots: [] };
    }
    const slots = generateSlots({
      timeZone: shop.timezone,
      date,
      now: new Date(),
      settings: {
        slotIntervalMinutes: shop.slotIntervalMinutes,
        minNoticeMinutes: shop.minNoticeMinutes,
        maxAdvanceDays: shop.maxAdvanceDays,
        bufferMinutes: shop.bufferMinutes,
      },
      durationMinutes: loaded.service.duration_minutes,
      shopWindows: loaded.shopWindows ?? [],
      barbers: loaded.barbers,
      closures: loaded.closures ?? [],
      timeBlocks: loaded.timeBlocks ?? [],
      bookings: loaded.bookings ?? [],
      requestedStaffId: staffId ?? null,
    });
    return {
      date,
      timeZone: shop.timezone,
      slots: slots.map((slot) => ({
        startsAt: new Date(slot.startMs).toISOString(),
        staffIds: slot.staffIds,
      })),
    };
  },

  async getAvailabilityDays(
    slug: string,
    serviceId: string,
    month: string,
    staffId: string | null | undefined,
  ): Promise<AvailabilityDaysResponse> {
    const { shop } = await loadShopCached(slug);
    const monthStart = `${month}-01`;
    const [yearText, monthText] = month.split("-");
    const year = Number(yearText);
    const monthNumber = Number(monthText);
    const nextMonthStart =
      monthNumber === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(monthNumber + 1).padStart(2, "0")}-01`;
    const lastDate = addLocalDays(nextMonthStart, -1);

    const loaded = await loadAvailabilityWindow(
      shop.id,
      serviceId,
      startOfLocalDayUtc(monthStart, shop.timezone),
      endOfLocalDayUtc(lastDate, shop.timezone),
      monthStart,
      nextMonthStart,
      staffId,
    );
    if (loaded.empty) return { month, dates: [] };

    const today = localDateOf(new Date(), shop.timezone);
    const lastBookable = addLocalDays(today, shop.maxAdvanceDays);
    const fromDate = monthStart > today ? monthStart : today;
    const toDate = lastDate < lastBookable ? lastDate : lastBookable;

    const dates: string[] = [];
    let cursor = fromDate;
    while (cursor <= toDate) {
      const closures = (loaded.closuresRaw ?? [])
        .filter(
          (closure) =>
            closure.starts_on <= cursor && closure.ends_on >= cursor,
        )
        .map((closure) => ({ staffId: closure.staff_id }));
      const generated = generateSlots({
        timeZone: shop.timezone,
        date: cursor,
        now: new Date(),
        settings: {
          slotIntervalMinutes: shop.slotIntervalMinutes,
          minNoticeMinutes: shop.minNoticeMinutes,
          maxAdvanceDays: shop.maxAdvanceDays,
          bufferMinutes: shop.bufferMinutes,
        },
        durationMinutes: loaded.service.duration_minutes,
        shopWindows: loaded.shopWindows ?? [],
        barbers: loaded.barbers,
        closures,
        timeBlocks: loaded.timeBlocks ?? [],
        bookings: loaded.bookings ?? [],
        requestedStaffId: staffId ?? null,
      });
      if (generated.length > 0) dates.push(cursor);
      cursor = addLocalDays(cursor, 1);
    }
    return { month, dates };
  },

  async createBooking(
    slug: string,
    input: {
      serviceId: string;
      staffId: string | null;
      startsAt: string;
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      customerNote?: string;
      turnstileToken?: string;
      phoneVerifiedToken?: string;
    },
    idempotencyKey?: string,
  ): Promise<BookingCreateResponse> {
    const phone = normalizeSriLankanPhone(input.customerPhone);
    if (!phone) {
      throw new ApiError(
        422,
        "validation_error",
        "Enter a valid Sri Lankan phone number.",
      );
    }
    const manageToken = randomToken(32);
    const tokenHash = await sha256Hex(manageToken);
    const result = (await rpc("create_public_booking", {
      p_slug: slug,
      p_service_id: input.serviceId,
      p_staff_id: input.staffId,
      p_starts_at: input.startsAt,
      p_customer_name: input.customerName,
      p_customer_phone: phone,
      p_customer_email: input.customerEmail?.trim().toLowerCase() ?? null,
      p_note: input.customerNote ?? null,
      p_idempotency_key: idempotencyKey ?? null,
      p_token_hash: tokenHash,
    })) as { reference: string; reused: boolean };

    if (result.reused) {
      return {
        reference: result.reference,
        manageToken: null,
        reused: true,
        booking: null,
      };
    }

    const view = (await rpc("get_booking_by_token", {
      p_token_hash: tokenHash,
    })) as { booking: BookingCreateResponse["booking"] };
    return {
      reference: result.reference,
      manageToken,
      reused: false,
      booking: view.booking,
    };
  },

  async getBooking(token: string): Promise<BookingResponse> {
    const view = (await rpc("get_booking_by_token", {
      p_token_hash: await sha256Hex(token),
    })) as { booking: BookingResponse["booking"] };
    return { booking: view.booking };
  },

  async rescheduleBooking(
    token: string,
    startsAt: string,
  ): Promise<BookingResponse> {
    const view = (await rpc("reschedule_booking_by_token", {
      p_token_hash: await sha256Hex(token),
      p_starts_at: startsAt,
    })) as { booking: BookingResponse["booking"] };
    return { booking: view.booking };
  },

  async lookupBooking(
    slug: string,
    reference: string,
    phoneInput: string,
  ): Promise<LookupResponse> {
    const phone = normalizeSriLankanPhone(phoneInput);
    if (!phone) {
      throw new ApiError(
        404,
        "not_found",
        "We could not find a booking with those details.",
      );
    }
    const manageToken = randomToken(32);
    const view = (await rpc("lookup_public_booking", {
      p_slug: slug,
      p_reference: reference,
      p_phone: phone,
      p_new_token_hash: await sha256Hex(manageToken),
    })) as { booking: LookupResponse["booking"] };
    return { manageToken, booking: view.booking };
  },

  async lookupBookingsByPhone(
    phoneInput: string,
    _turnstileToken?: string,
    _phoneVerifiedToken?: string,
  ): Promise<PhoneLookupResponse> {
    const phone = normalizeSriLankanPhone(phoneInput);
    if (!phone) {
      throw new ApiError(
        404,
        "not_found",
        "We could not find a booking with that phone number.",
      );
    }
    const result = (await rpc("lookup_bookings_by_phone", {
      p_phone: phone,
    })) as { bookings?: Array<Record<string, any>> };
    /* Older deployments answered with full bookings + tokens; read those
     * fields so a cached client keeps working mid-rollout. */
    const bookings = (result.bookings ?? []).map((item) => {
      if (!item.booking) return item as unknown as PhoneLookupItem;
      const booking = item.booking as LookupResponse["booking"];
      return {
        shopSlug: item.shopSlug as string,
        shopName: booking.shop?.name ?? "",
        timezone: booking.shop?.timezone ?? "Asia/Colombo",
        serviceName: booking.serviceName,
        staffName: booking.staffName ?? null,
        startsAt: booking.startsAt,
        status: booking.status,
      };
    });
    return { bookings };
  },

  async lookupBookingByPhone(
    phoneInput: string,
    reference: string,
    _turnstileToken?: string,
    _phoneVerifiedToken?: string,
  ): Promise<LookupResponse> {
    const phone = normalizeSriLankanPhone(phoneInput);
    if (!phone) {
      throw new ApiError(
        404,
        "not_found",
        "We could not find a booking with those details.",
      );
    }
    const manageToken = randomToken(32);
    const view = (await rpc("lookup_booking_by_phone", {
      p_phone: phone,
      p_reference: reference,
      p_new_token_hash: await sha256Hex(manageToken),
    })) as { booking: LookupResponse["booking"] };
    return { manageToken, booking: view.booking };
  },
  async sendOtp(
    phone: string,
    purpose: "booking" | "lookup",
  ): Promise<{ otpToken: string; expiresInSeconds: number; devCode?: string }> {
    return api.post("/public/otp/send", { phone, purpose });
  },

  async verifyOtp(
    otpToken: string,
    code: string,
    purpose: "booking" | "lookup",
  ): Promise<{ phone: string; phoneVerifiedToken: string }> {
    return api.post("/public/otp/verify", { otpToken, code, purpose });
  },
};

const remotePublicApi = {
  listShops(query: string): Promise<ShopDirectoryResponse> {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    const suffix = params.toString();
    return api.get<ShopDirectoryResponse>(
      `/public/shops${suffix ? `?${suffix}` : ""}`,
    );
  },
  getShop(slug: string): Promise<PublicShopResponse> {
    return api.get<PublicShopResponse>(`/public/shops/${slug}`);
  },
  getQueue(slug: string): Promise<PublicQueueStatus> {
    return api.get<PublicQueueStatus>(
      `/public/shops/${encodeURIComponent(slug)}/queue`,
    );
  },
  joinWalkIn(
    slug: string,
    input: {
      serviceId?: string | null;
      staffId?: string | null;
      customerName: string;
      customerPhone?: string;
    },
    idempotencyKey?: string,
  ): Promise<WalkInJoinResponse> {
    return api.post<WalkInJoinResponse>(
      `/public/shops/${encodeURIComponent(slug)}/walk-in`,
      { ...input, idempotencyKey },
    );
  },
  getWalkInStatus(token: string): Promise<PublicWalkInStatus> {
    return api.get<PublicWalkInStatus>(
      `/public/walk-in/${encodeURIComponent(token)}`,
    );
  },
  getAvailability(
    slug: string,
    serviceId: string,
    date: string,
    staffId: string | null | undefined,
  ): Promise<AvailabilityResponse> {
    const params = new URLSearchParams({ serviceId, date });
    if (staffId) params.set("staffId", staffId);
    return api.get<AvailabilityResponse>(
      `/public/shops/${slug}/availability?${params.toString()}`,
    );
  },
  getAvailabilityDays(
    slug: string,
    serviceId: string,
    month: string,
    staffId: string | null | undefined,
  ): Promise<AvailabilityDaysResponse> {
    const params = new URLSearchParams({ serviceId, month });
    if (staffId) params.set("staffId", staffId);
    return api.get<AvailabilityDaysResponse>(
      `/public/shops/${slug}/availability/days?${params.toString()}`,
    );
  },
  createBooking(
    slug: string,
    input: {
      serviceId: string;
      staffId: string | null;
      startsAt: string;
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      customerNote?: string;
      turnstileToken?: string;
      phoneVerifiedToken?: string;
    },
    idempotencyKey?: string,
  ): Promise<BookingCreateResponse> {
    return api.post<BookingCreateResponse>(
      `/public/shops/${slug}/bookings`,
      {
        serviceId: input.serviceId,
        staffId: input.staffId,
        startsAt: input.startsAt,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerEmail: input.customerEmail || undefined,
        customerNote: input.customerNote || undefined,
        turnstileToken: input.turnstileToken,
        phoneVerifiedToken: input.phoneVerifiedToken,
      },
      { idempotencyKey },
    );
  },
  getBooking(token: string): Promise<BookingResponse> {
    return api.get<BookingResponse>(`/public/bookings/${token}`);
  },
  rescheduleBooking(
    token: string,
    startsAt: string,
  ): Promise<BookingResponse> {
    return api.post<BookingResponse>(`/public/bookings/${token}/reschedule`, {
      startsAt,
    });
  },
  lookupBooking(
    slug: string,
    reference: string,
    phone: string,
  ): Promise<LookupResponse> {
    return api.post<LookupResponse>("/public/bookings/lookup", {
      slug,
      reference,
      phone,
    });
  },
  lookupBookingsByPhone(
    phone: string,
    turnstileToken?: string,
    phoneVerifiedToken?: string,
  ): Promise<PhoneLookupResponse> {
    return api.post<PhoneLookupResponse>("/public/bookings/lookup-by-phone", {
      phone,
      turnstileToken,
      phoneVerifiedToken,
    });
  },
  lookupBookingByPhone(
    phone: string,
    reference: string,
    turnstileToken?: string,
    phoneVerifiedToken?: string,
  ): Promise<LookupResponse> {
    return api.post<LookupResponse>(
      "/public/bookings/lookup-by-phone/claim",
      { phone, reference, turnstileToken, phoneVerifiedToken },
    );
  },
  sendOtp(
    phone: string,
    purpose: "booking" | "lookup",
  ): Promise<{ otpToken: string; expiresInSeconds: number; devCode?: string }> {
    return api.post("/public/otp/send", { phone, purpose });
  },
  verifyOtp(
    otpToken: string,
    code: string,
    purpose: "booking" | "lookup",
  ): Promise<{ phone: string; phoneVerifiedToken: string }> {
    return api.post("/public/otp/verify", { otpToken, code, purpose });
  },
};

export const publicApi = staticSupabaseMode ? supabasePublicApi : remotePublicApi;
