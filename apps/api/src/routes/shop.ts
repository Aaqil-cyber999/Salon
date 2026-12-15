import { Hono } from "hono";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import {
  accountsQuerySchema,
  bookingRescheduleSchema,
  bookingStatusUpdateSchema,
  bookingsQuerySchema,
  closureInputSchema,
  customersQuerySchema,
  serviceInputSchema,
  serviceUpdateSchema,
  shopProfileUpdateSchema,
  shopSettingsUpdateSchema,
  staffInputSchema,
  staffUpdateSchema,
  statsQuerySchema,
  timeBlockInputSchema,
  walkInBookingSchema,
  workingHoursReplaceSchema,
} from "@barberbook/shared/schemas";
import {
  normalizeSriLankanPhone,
  endOfLocalDayUtc,
  startOfLocalDayUtc,
} from "@barberbook/shared";
import { timeBlocks, type Shop } from "@barberbook/db";
import type { AppContext } from "../context";
import { forbidden, notFound, validationError } from "../errors";
import { parseJson, parseParams, parseQuery } from "../lib/validate";
import {
  loadShopMembership,
  requireAuth,
  requireOwner,
  requireStaffScope,
  scopedStaffId,
} from "../middleware";
import {
  createService,
  createStaff,
  listServices,
  listStaff,
  removeService,
  setStaffServices,
  updateService,
  updateStaff,
} from "../repos/catalogue";
import {
  createClosure,
  createTimeBlock,
  deleteClosure,
  deleteTimeBlock,
  listClosures,
  listTimeBlocks,
  listWorkingHours,
  replaceWorkingHours,
} from "../repos/schedule";
import {
  findBookingById,
  findCustomer,
  listCustomerBookings,
  listCustomers,
  listShopAccounts,
  listShopBookings,
  getTodayBookings,
  toBookingView,
  type BookingRecord,
} from "../repos/bookings";
import { getShopStats } from "../repos/stats";
import { updateShopProfile, updateShopSettings } from "../repos/shop";
import { publishShopQueueUpdate } from "../lib/shop-events";
import {
  changeBookingStatus,
  createBooking,
  rescheduleBooking,
} from "../services/booking";

const shopRoutes = new Hono<AppContext>();

shopRoutes.use("*", requireAuth, loadShopMembership);

/* Not strict: this router is mounted at /shops/:shopId, so c.req.param()
 * also carries the parent shopId and a strict object would reject it. */
const idParamSchema = z.object({ id: z.string().uuid() });
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.");

const scheduleQuerySchema = z
  .object({ staffId: z.string().uuid().optional() })
  .strict();

const timeBlocksQuerySchema = z
  .object({
    from: localDate.optional(),
    to: localDate.optional(),
    staffId: z.string().uuid().optional(),
  })
  .strict();

const staffServicesSchema = z
  .object({ serviceIds: z.array(z.string().uuid()).max(100) })
  .strict();

function settingsOf(c: {
  get: <K extends "shop" | "settings">(key: K) => AppContext["Variables"][K];
}): { shop: Shop; settings: AppContext["Variables"]["settings"] } {
  return { shop: c.get("shop"), settings: c.get("settings") };
}

function serializeShop(shop: Shop) {
  return {
    ...shop,
    latitude: shop.latitude === null ? null : Number(shop.latitude),
    longitude: shop.longitude === null ? null : Number(shop.longitude),
  };
}

/**
 * Staff accounts may only touch their own barber's bookings. Anything else
 * is a 404 so other barbers' work is not even confirmed to exist.
 */
async function loadScopedBooking(
  c: {
    get: <K extends "db" | "membership">(key: K) => AppContext["Variables"][K];
  },
  bookingId: string,
): Promise<BookingRecord> {
  const membership = c.get("membership");
  const record = await findBookingById(c.get("db").db, membership.shopId, bookingId);
  if (!record) throw notFound("Booking not found.");
  if (membership.role === "staff" && record.booking.staffId !== membership.staffId) {
    throw notFound("Booking not found.");
  }
  return record;
}

function bookingPayload(record: BookingRecord) {
  return toBookingView(record, { includeInternal: true });
}

/* ------------------------------------------------------------------ */
/* Profile and settings                                               */
/* ------------------------------------------------------------------ */

shopRoutes.get("/", async (c) => {
  return c.json({
    shop: serializeShop(c.get("shop")),
    settings: c.get("settings"),
    membership: c.get("membership"),
  });
});

shopRoutes.patch("/", requireOwner, async (c) => {
  const input = await parseJson(c, shopProfileUpdateSchema);
  const updated = await updateShopProfile(
    c.get("db").db,
    c.get("shop").id,
    input,
  );
  return c.json({ shop: serializeShop(updated) });
});

shopRoutes.get("/settings", requireOwner, async (c) => {
  return c.json({ settings: c.get("settings") });
});

shopRoutes.patch("/settings", requireOwner, async (c) => {
  const input = await parseJson(c, shopSettingsUpdateSchema);
  const settings = await updateShopSettings(
    c.get("db").db,
    c.get("shop").id,
    input,
  );
  return c.json({ settings });
});

/* ------------------------------------------------------------------ */
/* Services                                                           */
/* ------------------------------------------------------------------ */

shopRoutes.get("/services", async (c) => {
  const services = await listServices(c.get("db").db, c.get("shop").id);
  return c.json({ services });
});

shopRoutes.post("/services", requireOwner, async (c) => {
  const input = await parseJson(c, serviceInputSchema);
  const service = await createService(c.get("db").db, c.get("shop").id, input);
  return c.json({ service }, 201);
});

shopRoutes.patch("/services/:id", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, serviceUpdateSchema);
  const service = await updateService(
    c.get("db").db,
    c.get("shop").id,
    id,
    input,
  );
  return c.json({ service });
});

shopRoutes.delete("/services/:id", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const result = await removeService(c.get("db").db, c.get("shop").id, id);
  return c.json({ ok: true, ...result });
});

/* ------------------------------------------------------------------ */
/* Barbers                                                            */
/* ------------------------------------------------------------------ */

shopRoutes.get("/staff", async (c) => {
  const staff = await listStaff(c.get("db").db, c.get("shop").id);
  return c.json({ staff });
});

shopRoutes.post("/staff", requireOwner, async (c) => {
  const input = await parseJson(c, staffInputSchema);
  if ((input.email && !input.password) || (input.password && !input.email)) {
    throw validationError("Provide both email and password, or leave both empty.");
  }
  const barber = await createStaff(c.get("db").db, c.get("shop").id, input);
  return c.json({ staff: barber }, 201);
});

shopRoutes.patch("/staff/:id", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, staffUpdateSchema);
  const barber = await updateStaff(
    c.get("db").db,
    c.get("shop").id,
    id,
    input,
  );
  return c.json({ staff: barber });
});

shopRoutes.put("/staff/:id/services", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, staffServicesSchema);
  await setStaffServices(c.get("db").db, c.get("shop").id, id, input.serviceIds);
  const barber = (await listStaff(c.get("db").db, c.get("shop").id)).find(
    (row) => row.id === id,
  );
  if (!barber) throw notFound("Barber not found.");
  return c.json({ staff: barber });
});

/* ------------------------------------------------------------------ */
/* Schedule                                                           */
/* ------------------------------------------------------------------ */

function resolveScheduleStaffId(
  c: {
    get: <K extends "membership">(key: K) => AppContext["Variables"][K];
  },
  requested: string | undefined,
): string | null {
  const membership = c.get("membership");
  if (membership.role === "staff") {
    if (!membership.staffId) {
      throw forbidden("Your account is not linked to a barber yet.");
    }
    if (requested && requested !== membership.staffId) {
      throw forbidden("You can only manage your own schedule.");
    }
    return membership.staffId;
  }
  return requested ?? null;
}

shopRoutes.get("/working-hours", async (c) => {
  const query = parseQuery(c, scheduleQuerySchema);
  const staffId = resolveScheduleStaffId(c, query.staffId);
  const hours = await listWorkingHours(c.get("db").db, c.get("shop").id, staffId);
  return c.json({ staffId, hours });
});

shopRoutes.put("/working-hours", async (c) => {
  const input = await parseJson(c, workingHoursReplaceSchema);
  const staffId = resolveScheduleStaffId(c, input.staffId ?? undefined);
  const hours = await replaceWorkingHours(c.get("db").db, c.get("shop").id, {
    staffId,
    windows: input.windows,
  });
  return c.json({ staffId, hours });
});

shopRoutes.get("/closures", requireOwner, async (c) => {
  const closures = await listClosures(c.get("db").db, c.get("shop").id);
  return c.json({ closures });
});

shopRoutes.post("/closures", requireOwner, async (c) => {
  const input = await parseJson(c, closureInputSchema);
  const closure = await createClosure(c.get("db").db, c.get("shop").id, input);
  return c.json({ closure }, 201);
});

shopRoutes.delete("/closures/:id", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  await deleteClosure(c.get("db").db, c.get("shop").id, id);
  return c.json({ ok: true });
});

shopRoutes.get("/time-blocks", requireStaffScope, async (c) => {
  const query = parseQuery(c, timeBlocksQuerySchema);
  const membership = c.get("membership");
  const staffId =
    membership.role === "staff" ? membership.staffId ?? undefined : query.staffId;
  const from = query.from
    ? startOfLocalDayUtc(query.from, c.get("shop").timezone)
    : new Date();
  const to = query.to
    ? endOfLocalDayUtc(query.to, c.get("shop").timezone)
    : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  const blocks = await listTimeBlocks(
    c.get("db").db,
    c.get("shop").id,
    from,
    to,
    staffId,
  );
  return c.json({ timeBlocks: blocks });
});

shopRoutes.post("/time-blocks", requireStaffScope, async (c) => {
  const input = await parseJson(c, timeBlockInputSchema);
  const membership = c.get("membership");
  if (membership.role === "staff" && input.staffId !== membership.staffId) {
    throw forbidden("You can only block your own time.");
  }
  const block = await createTimeBlock(
    c.get("db").db,
    c.get("shop").id,
    input,
    c.get("userId"),
  );
  return c.json({ timeBlock: block }, 201);
});

shopRoutes.delete("/time-blocks/:id", requireStaffScope, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const membership = c.get("membership");
  if (membership.role === "staff") {
    const [block] = await c
      .get("db")
      .db.select({ staffId: timeBlocks.staffId })
      .from(timeBlocks)
      .where(
        and(eq(timeBlocks.shopId, c.get("shop").id), eq(timeBlocks.id, id)),
      )
      .limit(1);
    if (!block || block.staffId !== membership.staffId) {
      throw notFound("Time block not found.");
    }
  }
  await deleteTimeBlock(c.get("db").db, c.get("shop").id, id);
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Bookings                                                           */
/* ------------------------------------------------------------------ */

shopRoutes.get("/bookings", requireStaffScope, async (c) => {
  const query = parseQuery(c, bookingsQuerySchema);
  const staffId =
    c.get("membership").role === "staff"
      ? c.get("membership").staffId ?? undefined
      : query.staffId;
  const { items, nextCursor } = await listShopBookings(
    c.get("db").db,
    c.get("shop").id,
    {
      from: query.from,
      to: query.to,
      status: query.status,
      staffId,
      cursor: query.cursor,
      limit: query.limit,
      timeZone: c.get("shop").timezone,
      direction: query.direction,
    },
  );
  return c.json({ bookings: items.map(bookingPayload), nextCursor });
});

shopRoutes.get("/bookings/today", requireStaffScope, async (c) => {
  const staffId =
    c.get("membership").role === "staff"
      ? c.get("membership").staffId ?? undefined
      : undefined;
  const items = await getTodayBookings(
    c.get("db").db,
    c.get("shop").id,
    c.get("shop").timezone,
    staffId,
  );
  return c.json({ bookings: items.map(bookingPayload) });
});

shopRoutes.post("/bookings", requireStaffScope, async (c) => {
  const input = await parseJson(c, walkInBookingSchema);
  const membership = c.get("membership");
  if (membership.role === "staff" && input.staffId !== membership.staffId) {
    throw forbidden("You can only add bookings to your own column.");
  }
  const startsAt = input.now ? new Date() : new Date(input.startsAt as string);
  const phone = input.customerPhone
    ? normalizeSriLankanPhone(input.customerPhone)
    : null;
  if (input.customerPhone && !phone) {
    throw validationError("Enter a valid Sri Lankan phone number.");
  }

  const result = await createBooking(c.get("db").db, settingsOf(c), {
    serviceId: input.serviceId,
    staffId: input.staffId,
    startsAt,
    customerName: input.customerName,
    customerPhoneE164: phone ?? "",
    customerNote: input.customerNote ?? null,
    source: "walk_in",
    createdByUserId: c.get("userId"),
    enforcePolicy: false,
    allowOutsideHours: input.allowOutsideHours,
    startedNow: input.now === true,
  });

  const record = await findBookingById(
    c.get("db").db,
    c.get("shop").id,
    result.booking.id,
  );
  if (!record) throw notFound("Booking not found.");
  publishShopQueueUpdate(c.get("shop").id);
  return c.json({ booking: bookingPayload(record) }, 201);
});

shopRoutes.patch("/bookings/:id/status", requireStaffScope, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, bookingStatusUpdateSchema);
  const record = await loadScopedBooking(c, id);
  await changeBookingStatus(c.get("db").db, settingsOf(c), record.booking, input.to, {
    actorUserId: c.get("userId"),
    actorKind: "shop_user",
    reason: input.reason ?? null,
    chargeCents: input.chargeCents,
    tipCents: input.tipCents,
    paymentMethod: input.paymentMethod,
  });
  const fresh = await findBookingById(c.get("db").db, c.get("shop").id, id);
  if (!fresh) throw notFound("Booking not found.");
  publishShopQueueUpdate(c.get("shop").id);
  return c.json({ booking: bookingPayload(fresh) });
});

shopRoutes.post("/bookings/:id/reschedule", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, bookingRescheduleSchema);
  const record = await loadScopedBooking(c, id);
  await rescheduleBooking(
    c.get("db").db,
    settingsOf(c),
    record.booking,
    new Date(input.startsAt),
    input.staffId,
    {
      enforcePolicy: false,
      allowOutsideHours: input.allowOutsideHours,
      actorUserId: c.get("userId"),
      actorKind: "shop_user",
    },
  );
  const fresh = await findBookingById(c.get("db").db, c.get("shop").id, id);
  if (!fresh) throw notFound("Booking not found.");
  publishShopQueueUpdate(c.get("shop").id);
  return c.json({ booking: bookingPayload(fresh) });
});

/* ------------------------------------------------------------------ */
/* Customers and stats                                                */
/* ------------------------------------------------------------------ */

shopRoutes.get("/customers", requireOwner, async (c) => {
  const query = parseQuery(c, customersQuerySchema);
  const customers = await listCustomers(
    c.get("db").db,
    c.get("shop").id,
    query.q,
    query.limit,
  );
  return c.json({ customers });
});

shopRoutes.get("/customers/:id", requireOwner, async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const db = c.get("db").db;
  const customer = await findCustomer(db, c.get("shop").id, id);
  if (!customer) throw notFound("Customer not found.");
  const bookings = await listCustomerBookings(db, c.get("shop").id, id);
  return c.json({ customer, bookings: bookings.map(bookingPayload) });
});

shopRoutes.get("/stats", requireOwner, async (c) => {
  const query = parseQuery(c, statsQuerySchema);
  const stats = await getShopStats(
    c.get("db").db,
    c.get("shop").id,
    query.range ?? "today",
    c.get("shop").timezone,
  );
  return c.json({ stats });
});

/** Income ledger: completed jobs with what was actually collected. */
shopRoutes.get("/accounts", requireOwner, async (c) => {
  const query = parseQuery(c, accountsQuerySchema);
  const entries = await listShopAccounts(
    c.get("db").db,
    c.get("shop").id,
    query.from,
    query.to,
    c.get("shop").timezone,
  );
  return c.json({
    from: query.from,
    to: query.to,
    currency: c.get("shop").currency,
    entries,
  });
});

export default shopRoutes;
