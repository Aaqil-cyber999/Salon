import { and, asc, desc, eq, gt, gte, ilike, lt, or, sql } from "drizzle-orm";
import {
  bookingStatusHistory,
  bookings,
  customers,
  services,
  shopSettings,
  shops,
  staff,
  type BookingRow,
  type DbClient,
  type Shop,
  type ShopSettingsRow,
  type StaffRow,
} from "@barberbook/db";
import {
  endOfLocalDayUtc,
  localDateOf,
  startOfLocalDayUtc,
  type BookingStatus,
  type BookingView,
} from "@barberbook/shared";

export type BookingRecord = {
  booking: BookingRow;
  shop: Shop;
  settings: ShopSettingsRow;
  staffName: string | null;
};

const bookingSelection = {
  booking: bookings,
  shop: shops,
  settings: shopSettings,
  staffName: staff.displayName,
};

export async function findBookingByTokenHash(
  db: DbClient,
  tokenHash: string,
): Promise<BookingRecord | null> {
  const [row] = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(eq(bookings.manageTokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

export async function findBookingById(
  db: DbClient,
  shopId: string,
  bookingId: string,
): Promise<BookingRecord | null> {
  const [row] = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(and(eq(bookings.shopId, shopId), eq(bookings.id, bookingId)))
    .limit(1);
  return row ?? null;
}

/** Platform-admin lookup: the shop is taken from the booking itself. */
export async function findBookingByIdAnyShop(
  db: DbClient,
  bookingId: string,
): Promise<BookingRecord | null> {
  const [row] = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(eq(bookings.id, bookingId))
    .limit(1);
  return row ?? null;
}

/** Every booking made with this phone number at an active shop, newest first.
 * Powers the phone-only "find my booking" lookup. */
export async function findBookingsByPhone(
  db: DbClient,
  phone: string,
  since: Date,
  limit = 20,
): Promise<BookingRecord[]> {
  return db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(
      and(
        eq(bookings.customerPhoneE164, phone),
        eq(shops.status, "active"),
        gte(bookings.startsAt, since),
      ),
    )
    .orderBy(desc(bookings.startsAt))
    .limit(limit);
}

export async function findBookingByReference(
  db: DbClient,
  shopId: string,
  reference: string,
): Promise<BookingRecord | null> {
  const [row] = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(
      and(eq(bookings.shopId, shopId), eq(bookings.reference, reference)),
    )
    .limit(1);
  return row ?? null;
}

export function canCustomerManage(
  booking: BookingRow,
  settings: ShopSettingsRow,
  now: Date = new Date(),
): { canCancel: boolean; canReschedule: boolean } {
  const mutable =
    booking.status === "pending" || booking.status === "confirmed";
  const minutesUntil = (booking.startsAt.getTime() - now.getTime()) / 60_000;
  return {
    canCancel:
      mutable &&
      settings.allowCustomerCancel &&
      minutesUntil >= settings.cancelCutoffMinutes,
    canReschedule:
      mutable &&
      settings.allowCustomerReschedule &&
      minutesUntil >= settings.rescheduleCutoffMinutes,
  };
}

export function toBookingView(
  record: BookingRecord,
  options: { includeInternal?: boolean; now?: Date } = {},
): BookingView {
  const { booking, shop, settings } = record;
  const { canCancel, canReschedule } = canCustomerManage(
    booking,
    settings,
    options.now ?? new Date(),
  );

  return {
    id: booking.id,
    reference: booking.reference,
    queueToken: booking.queueToken ?? null,
    status: booking.status,
    source: booking.source,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    createdAt: booking.createdAt.toISOString(),
    serviceId: booking.serviceId,
    serviceName: booking.serviceName,
    staffId: booking.staffId,
    staffName: record.staffName,
    durationMinutes: booking.durationMinutes,
    servicePriceCents: booking.servicePriceCents,
    appointmentFeeCents: booking.appointmentFeeCents,
    totalCents: booking.totalCents,
    completedAt: booking.completedAt ? booking.completedAt.toISOString() : null,
    chargeCents: booking.chargeCents ?? null,
    tipCents: booking.tipCents ?? 0,
    paymentMethod: (booking.paymentMethod as BookingView["paymentMethod"]) ?? null,
    customerName: booking.customerName,
    customerPhone: booking.customerPhoneE164,
    customerNote: booking.customerNote,
    internalNote: options.includeInternal ? booking.internalNote : null,
    cancelledBy: booking.cancelledBy,
    cancelReason: booking.cancelReason,
    canCancel,
    canReschedule,
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      logoUrl: shop.logoUrl,
      accentColor: shop.accentColor,
      addressLine: shop.addressLine,
      city: shop.city,
      phone: shop.phone,
      whatsappNumber: shop.whatsappNumber,
      timezone: shop.timezone,
      currency: shop.currency,
      feePolicy: settings.feePolicy,
      feePolicyText: settings.feePolicyText,
      allowCustomerCancel: settings.allowCustomerCancel,
      cancelCutoffMinutes: settings.cancelCutoffMinutes,
      allowCustomerReschedule: settings.allowCustomerReschedule,
      rescheduleCutoffMinutes: settings.rescheduleCutoffMinutes,
    },
  };
}

export type BookingListOptions = {
  from?: string;
  to?: string;
  status?: BookingStatus;
  staffId?: string;
  cursor?: string;
  limit?: number;
  timeZone: string;
  direction?: "asc" | "desc";
};

export async function listShopBookings(
  db: DbClient,
  shopId: string,
  options: BookingListOptions,
): Promise<{ items: BookingRecord[]; nextCursor: string | null }> {
  const limit = Math.min(options.limit ?? 50, 200);
  const conditions = [eq(bookings.shopId, shopId)];

  if (options.from) {
    conditions.push(
      gte(bookings.startsAt, startOfLocalDayUtc(options.from, options.timeZone)),
    );
  }
  if (options.to) {
    conditions.push(
      lt(bookings.startsAt, endOfLocalDayUtc(options.to, options.timeZone)),
    );
  }
  if (options.status) conditions.push(eq(bookings.status, options.status));
  if (options.staffId) conditions.push(eq(bookings.staffId, options.staffId));
  if (options.cursor) {
    const cursorDate = new Date(options.cursor);
    if (!Number.isNaN(cursorDate.getTime())) {
      conditions.push(gt(bookings.startsAt, cursorDate));
    }
  }

  const rows = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(and(...conditions))
    .orderBy(
      options.direction === "desc"
        ? desc(bookings.startsAt)
        : asc(bookings.startsAt),
    )
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? last.booking.startsAt.toISOString() : null,
  };
}

export type AdminBookingListOptions = {
  shopId?: string;
  from?: Date;
  to?: Date;
  status?: BookingStatus;
  limit?: number;
};

/** Platform-admin listing across every shop. */
export async function listAdminBookings(
  db: DbClient,
  options: AdminBookingListOptions,
): Promise<BookingRecord[]> {
  const limit = Math.min(options.limit ?? 100, 200);
  const conditions = [];

  if (options.shopId) conditions.push(eq(bookings.shopId, options.shopId));
  if (options.from) conditions.push(gte(bookings.startsAt, options.from));
  if (options.to) conditions.push(lt(bookings.startsAt, options.to));
  if (options.status) conditions.push(eq(bookings.status, options.status));

  return db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(bookings.startsAt))
    .limit(limit);
}

export async function getTodayBookings(
  db: DbClient,
  shopId: string,
  timeZone: string,
  staffId?: string,
): Promise<BookingRecord[]> {
  const today = localDateOf(new Date(), timeZone);
  const { items } = await listShopBookings(db, shopId, {
    from: today,
    to: today,
    timeZone,
    limit: 200,
    staffId,
  });
  return items;
}

export async function addStatusHistory(
  db: DbClient,
  params: {
    shopId: string;
    bookingId: string;
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    changedByKind: "customer" | "shop_user" | "system";
    changedByUserId?: string | null;
    note?: string | null;
  },
): Promise<void> {
  await db.insert(bookingStatusHistory).values({
    shopId: params.shopId,
    bookingId: params.bookingId,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    changedByKind: params.changedByKind,
    changedByUserId: params.changedByUserId ?? null,
    note: params.note ?? null,
  });
}

export type CustomerSummary = {
  id: string;
  fullName: string | null;
  phoneE164: string;
  createdAt: string;
  lastBookingAt: string | null;
  bookingCount: number;
};

export async function listCustomers(
  db: DbClient,
  shopId: string,
  query?: string,
  limit = 50,
): Promise<CustomerSummary[]> {
  const conditions = [
    eq(customers.shopId, shopId),
    sql`${customers.phoneE164} not like 'walkin:%'`,
  ];
  if (query) {
    const like = `%${query}%`;
    const filter = or(
      ilike(customers.fullName, like),
      ilike(customers.phoneE164, like),
    );
    if (filter) conditions.push(filter);
  }

  const rows = await db
    .select({
      customer: customers,
      bookingCount: sql<number>`count(${bookings.id})::int`,
    })
    .from(customers)
    .leftJoin(bookings, eq(bookings.customerId, customers.id))
    .where(and(...conditions))
    .groupBy(customers.id)
    .orderBy(desc(customers.lastBookingAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.customer.id,
    fullName: row.customer.fullName,
    phoneE164: row.customer.phoneE164,
    createdAt: row.customer.createdAt.toISOString(),
    lastBookingAt: row.customer.lastBookingAt?.toISOString() ?? null,
    bookingCount: Number(row.bookingCount),
  }));
}

export async function listCustomerBookings(
  db: DbClient,
  shopId: string,
  customerId: string,
): Promise<BookingRecord[]> {
  const rows = await db
    .select(bookingSelection)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(shopSettings, eq(shopSettings.shopId, bookings.shopId))
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(
      and(eq(bookings.shopId, shopId), eq(bookings.customerId, customerId)),
    )
    .orderBy(desc(bookings.startsAt))
    .limit(100);
  return rows;
}

export async function findCustomer(
  db: DbClient,
  shopId: string,
  customerId: string,
) {
  const [row] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.shopId, shopId), eq(customers.id, customerId)))
    .limit(1);
  return row ?? null;
}

export async function findStaffRow(
  db: DbClient,
  shopId: string,
  staffId: string,
): Promise<StaffRow | null> {
  const [row] = await db
    .select()
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.id, staffId)))
    .limit(1);
  return row ?? null;
}

export async function findServiceRow(
  db: DbClient,
  shopId: string,
  serviceId: string,
) {
  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.shopId, shopId), eq(services.id, serviceId)))
    .limit(1);
  return row ?? null;
}

export type AccountRow = {
  id: string;
  reference: string;
  completedAt: string;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  customerName: string;
  chargeCents: number;
  tipCents: number;
  totalCents: number;
  paymentMethod: string | null;
};

/** Completed bookings between two local days, for the income ledger. */
export async function listShopAccounts(
  db: DbClient,
  shopId: string,
  from: string,
  to: string,
  timeZone: string,
): Promise<AccountRow[]> {
  const rows = await db
    .select({
      booking: bookings,
      staffName: staff.displayName,
    })
    .from(bookings)
    .leftJoin(
      staff,
      and(eq(staff.shopId, bookings.shopId), eq(staff.id, bookings.staffId)),
    )
    .where(
      and(
        eq(bookings.shopId, shopId),
        eq(bookings.status, "completed"),
        gte(bookings.completedAt, startOfLocalDayUtc(from, timeZone)),
        lt(bookings.completedAt, endOfLocalDayUtc(to, timeZone)),
      ),
    )
    .orderBy(desc(bookings.completedAt))
    .limit(1000);

  return rows
    .filter((row) => row.booking.completedAt !== null)
    .map((row) => {
      const chargeCents = row.booking.chargeCents ?? row.booking.totalCents;
      const tipCents = row.booking.tipCents ?? 0;
      return {
        id: row.booking.id,
        reference: row.booking.reference,
        completedAt: (row.booking.completedAt as Date).toISOString(),
        serviceName: row.booking.serviceName,
        staffId: row.booking.staffId,
        staffName: row.staffName ?? null,
        customerName: row.booking.customerName,
        chargeCents,
        tipCents,
        totalCents: chargeCents + tipCents,
        paymentMethod: row.booking.paymentMethod ?? null,
      };
    });
}
