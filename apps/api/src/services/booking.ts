import { and, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import {
  bookings,
  customers,
  services,
  shopClosures,
  staff,
  staffServices,
  timeBlocks,
  type BookingRow,
  type Db,
  type DbClient,
  type DbTransaction,
} from "@barberbook/db";
import {
  ACTIVE_BOOKING_STATUSES,
  addLocalDays,
  canTransition,
  endOfLocalDayUtc,
  localDateOf,
  startOfLocalDayUtc,
  type BookingStatus,
} from "@barberbook/shared";
import { conflict, notFound } from "../errors";
import {
  generateReference,
  randomToken,
  sha256Hex,
} from "../lib/crypto";
import { isUniqueViolation } from "../lib/pg";
import { addStatusHistory } from "../repos/bookings";
import { assertStartAvailable, isInsideOpeningHours } from "../repos/availability";
import type { ShopWithSettings } from "../repos/shop";

export type CreateBookingParams = {
  serviceId: string;
  staffId: string | null;
  startsAt: Date;
  customerName: string;
  customerPhoneE164: string;
  /** Optional; used only for transactional email, never required to book. */
  customerEmail?: string | null;
  customerNote?: string | null;
  idempotencyKey?: string | null;
  source: "online" | "walk_in" | "manual";
  createdByUserId?: string | null;
  /** Online bookings obey notice, grid and advance rules. Walk-ins do not. */
  enforcePolicy: boolean;
  allowOutsideHours?: boolean;
  startedNow?: boolean;
};

export type CreateBookingResult = {
  booking: BookingRow;
  manageToken?: string;
  reused: boolean;
};

type LinkedBarber = { id: string; sortOrder: number };

async function lockBarbers(
  tx: DbTransaction,
  shopId: string,
  staffIds: string[],
): Promise<void> {
  if (staffIds.length === 0) return;
  // Deterministic (sorted) lock order avoids deadlocks between concurrent
  // bookings that target the same set of barbers.
  await tx
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), inArray(staff.id, staffIds)))
    .orderBy(staff.id)
    .for("update");
}

async function loadLinkedBarbers(
  tx: DbClient,
  shopId: string,
  serviceId: string,
): Promise<LinkedBarber[]> {
  return tx
    .select({ id: staff.id, sortOrder: staff.sortOrder })
    .from(staff)
    .innerJoin(
      staffServices,
      and(
        eq(staffServices.shopId, staff.shopId),
        eq(staffServices.staffId, staff.id),
      ),
    )
    .where(
      and(
        eq(staff.shopId, shopId),
        eq(staff.isActive, true),
        eq(staffServices.serviceId, serviceId),
      ),
    )
    .orderBy(staff.sortOrder, staff.displayName);
}

async function pickLeastBusyBarber(
  tx: DbClient,
  shopId: string,
  timeZone: string,
  startsAt: Date,
  candidates: LinkedBarber[],
): Promise<LinkedBarber> {
  if (candidates.length === 1) return candidates[0] as LinkedBarber;
  const date = localDateOf(startsAt, timeZone);
  const dayStart = startOfLocalDayUtc(date, timeZone);
  const dayEnd = endOfLocalDayUtc(date, timeZone);

  const counts = await tx
    .select({
      staffId: bookings.staffId,
      total: sql<number>`count(*)::int`,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.shopId, shopId),
        inArray(
          bookings.staffId,
          candidates.map((barber) => barber.id),
        ),
        gte(bookings.startsAt, dayStart),
        lt(bookings.startsAt, dayEnd),
        inArray(bookings.status, [
          "pending",
          "confirmed",
          "arrived",
          "in_progress",
          "completed",
          "no_show",
        ]),
      ),
    )
    .groupBy(bookings.staffId);

  const countByStaff = new Map(
    counts.map((row) => [row.staffId, Number(row.total)]),
  );
  return [...candidates].sort((a, b) => {
    const difference =
      (countByStaff.get(a.id) ?? 0) - (countByStaff.get(b.id) ?? 0);
    if (difference !== 0) return difference;
    return a.sortOrder - b.sortOrder;
  })[0] as LinkedBarber;
}

async function assertNoOverlap(
  tx: DbClient,
  shopId: string,
  staffId: string,
  startsAt: Date,
  endsAt: Date,
  excludeBookingId?: string | null,
): Promise<void> {
  const conditions = [
    eq(bookings.shopId, shopId),
    eq(bookings.staffId, staffId),
    inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
    lt(bookings.startsAt, endsAt),
    gt(bookings.occupiesUntil, startsAt),
  ];
  if (excludeBookingId) {
    conditions.push(sql`${bookings.id} <> ${excludeBookingId}`);
  }
  const [row] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(...conditions))
    .limit(1);
  if (row) {
    throw conflict(
      "slot_unavailable",
      "That barber already has a booking then. Pick another time.",
    );
  }
}

async function assertShopOpen(
  tx: DbClient,
  shopWithSettings: ShopWithSettings,
  staffId: string,
  startsAt: Date,
  endsAt: Date,
  allowOutsideHours: boolean,
): Promise<void> {
  const { shop } = shopWithSettings;
  const date = localDateOf(startsAt, shop.timezone);

  const [closure] = await tx
    .select({ id: shopClosures.id, reason: shopClosures.reason })
    .from(shopClosures)
    .where(
      and(
        eq(shopClosures.shopId, shop.id),
        lte(shopClosures.startsOn, date),
        gte(shopClosures.endsOn, date),
        or(isNull(shopClosures.staffId), eq(shopClosures.staffId, staffId)),
      ),
    )
    .limit(1);

  if (closure) {
    throw conflict(
      "slot_unavailable",
      closure.reason
        ? `The shop is closed then: ${closure.reason}.`
        : "The shop is closed at that time.",
    );
  }

  const [block] = await tx
    .select({ id: timeBlocks.id })
    .from(timeBlocks)
    .where(
      and(
        eq(timeBlocks.shopId, shop.id),
        eq(timeBlocks.staffId, staffId),
        lt(timeBlocks.startsAt, endsAt),
        gt(timeBlocks.endsAt, startsAt),
      ),
    )
    .limit(1);
  if (block) {
    throw conflict(
      "slot_unavailable",
      "That barber has a break or errand blocked at that time.",
    );
  }

  if (allowOutsideHours) return;

  const inside = await isInsideOpeningHours(
    tx,
    shop.id,
    shop.timezone,
    staffId,
    startsAt,
    endsAt,
  );
  if (!inside) {
    throw conflict(
      "slot_unavailable",
      "That time is outside opening hours. Confirm to book outside hours.",
    );
  }
}

/**
 * Issues the next per-day queue token atomically, mirroring the hosted
 * public.shop_queue_counters logic so API bookings share the numbering.
 */
async function issueQueueToken(
  tx: DbClient,
  shopId: string,
  timeZone: string,
  startsAt: Date,
  kind: "walkin" | "appointment",
): Promise<string> {
  const day = localDateOf(startsAt, timeZone);
  const rows = (await tx.execute(sql`
    insert into public.shop_queue_counters as c (shop_id, day, kind, last_number)
    values (${shopId}, ${day}, ${kind}, 1)
    on conflict (shop_id, day, kind)
    do update set last_number = c.last_number + 1
    returning last_number
  `)) as unknown as Array<{ last_number: number }>;
  const next = Number(rows[0]?.last_number ?? 0);
  return `${kind === "walkin" ? "W" : "A"}-${String(next).padStart(3, "0")}`;
}

async function nextReference(tx: DbClient, shopId: string): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateReference();
    const [existing] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(eq(bookings.shopId, shopId), eq(bookings.reference, candidate)),
      )
      .limit(1);
    if (!existing) return candidate;
  }
  return generateReference();
}

export async function createBooking(
  db: Db,
  shopWithSettings: ShopWithSettings,
  params: CreateBookingParams,
): Promise<CreateBookingResult> {
  const { shop, settings } = shopWithSettings;

  if (shop.status !== "active") {
    throw conflict("shop_suspended", "This shop is not accepting bookings.");
  }

  try {
    return await db.transaction(async (tx) => {
      if (params.idempotencyKey) {
        const [existing] = await tx
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.shopId, shop.id),
              eq(bookings.idempotencyKey, params.idempotencyKey),
            ),
          )
          .limit(1);
        if (existing) return { booking: existing, reused: true };
      }

      const [service] = await tx
        .select()
        .from(services)
        .where(
          and(
            eq(services.shopId, shop.id),
            eq(services.id, params.serviceId),
            eq(services.isActive, true),
          ),
        )
        .limit(1);
      if (!service) throw notFound("Service not found.");

      const linked = await loadLinkedBarbers(tx, shop.id, service.id);
      if (linked.length === 0) {
        throw conflict("slot_unavailable", "No barber offers this service yet.");
      }
      await lockBarbers(
        tx,
        shop.id,
        linked.map((barber) => barber.id),
      );

      let candidates = linked;
      if (params.staffId) {
        if (!linked.some((barber) => barber.id === params.staffId)) {
          throw conflict(
            "slot_unavailable",
            "That barber does not offer this service.",
          );
        }
        candidates = linked.filter((barber) => barber.id === params.staffId);
      }

      const endsAt = new Date(
        params.startsAt.getTime() + service.durationMinutes * 60_000,
      );
      const occupiesUntil = new Date(
        endsAt.getTime() + settings.bufferMinutes * 60_000,
      );

      if (params.enforcePolicy) {
        const availability = await assertStartAvailable(
          tx,
          shopWithSettings,
          service.id,
          params.startsAt,
          params.staffId,
          null,
        );
        candidates = linked.filter((barber) =>
          availability.staffIds.includes(barber.id),
        );
        if (params.staffId) {
          candidates = candidates.filter(
            (barber) => barber.id === params.staffId,
          );
        }
      } else {
        // Walk-ins still may never overlap, and need an explicit override to
        // sit outside opening hours or on a closure.
        for (const candidate of candidates) {
          await assertNoOverlap(
            tx,
            shop.id,
            candidate.id,
            params.startsAt,
            occupiesUntil,
          );
          await assertShopOpen(
            tx,
            shopWithSettings,
            candidate.id,
            params.startsAt,
            endsAt,
            Boolean(params.allowOutsideHours),
          );
        }
      }

      if (candidates.length === 0) {
        throw conflict(
          "slot_unavailable",
          "That time was just taken. Please pick another slot.",
        );
      }

      const chosen = await pickLeastBusyBarber(
        tx,
        shop.id,
        shop.timezone,
        params.startsAt,
        candidates,
      );

      if (params.enforcePolicy) {
        const [countRow] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(bookings)
          .where(
            and(
              eq(bookings.shopId, shop.id),
              eq(bookings.customerPhoneE164, params.customerPhoneE164),
              inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
              gt(bookings.endsAt, new Date()),
            ),
          );
        if (Number(countRow?.total ?? 0) >= settings.maxActiveBookingsPerPhone) {
          throw conflict(
            "booking_limit_reached",
            `You already have ${settings.maxActiveBookingsPerPhone} active bookings at this shop. Cancel one first or call the shop.`,
          );
        }
      }

      const phone =
        params.customerPhoneE164 || `walkin:${crypto.randomUUID()}`;
      const [customer] = await tx
        .insert(customers)
        .values({
          shopId: shop.id,
          fullName: params.customerName,
          phoneE164: phone,
          lastBookingAt: params.startsAt,
        })
        .onConflictDoUpdate({
          target: [customers.shopId, customers.phoneE164],
          set: {
            fullName: params.customerName,
            lastBookingAt: params.startsAt,
          },
        })
        .returning();
      if (!customer) throw new Error("Failed to upsert customer");

      const feeCents =
        service.appointmentFeeCents ?? settings.appointmentFeeCents;
      const isOnline = params.source === "online";
      const status: BookingStatus = isOnline
        ? settings.bookingMode === "approval"
          ? "pending"
          : "confirmed"
        : params.startedNow
          ? "arrived"
          : "confirmed";

      const manageToken = isOnline ? randomToken(32) : null;
      const tokenHash = manageToken ? await sha256Hex(manageToken) : null;
      const reference = await nextReference(tx, shop.id);
      const queueToken = await issueQueueToken(
        tx,
        shop.id,
        shop.timezone,
        params.startsAt,
        params.startedNow ? "walkin" : "appointment",
      );

      const [booking] = await tx
        .insert(bookings)
        .values({
          shopId: shop.id,
          reference,
          queueToken,
          staffId: chosen.id,
          serviceId: service.id,
          customerId: customer.id,
          customerName: params.customerName,
          customerPhoneE164: phone,
          customerEmail: params.customerEmail?.toLowerCase() ?? null,
          startsAt: params.startsAt,
          endsAt,
          occupiesUntil,
          status,
          source: params.source,
          serviceName: service.name,
          durationMinutes: service.durationMinutes,
          servicePriceCents: service.priceCents,
          appointmentFeeCents: feeCents,
          totalCents: service.priceCents + feeCents,
          customerNote: params.customerNote ?? null,
          manageTokenHash: tokenHash,
          idempotencyKey: params.idempotencyKey ?? null,
          createdByUserId: params.createdByUserId ?? null,
        })
        .returning();
      if (!booking) throw new Error("Failed to create booking");
      await addStatusHistory(tx, {
        shopId: shop.id,
        bookingId: booking.id,
        fromStatus: null,
        toStatus: status,
        changedByKind: isOnline ? "customer" : "shop_user",
        changedByUserId: params.createdByUserId ?? null,
        note: isOnline
          ? "Booked online"
          : params.source === "walk_in"
            ? "Walk-in added at the shop"
            : "Manual booking added by the shop",
      });

      return {
        booking,
        manageToken: manageToken ?? undefined,
        reused: false,
      };
    });
  } catch (error) {
    if (
      params.idempotencyKey &&
      isUniqueViolation(error) &&
      String((error as { constraint_name?: string }).constraint_name ?? "").includes(
        "idempotency",
      )
    ) {
      const [existing] = await db
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.shopId, shop.id),
            eq(bookings.idempotencyKey, params.idempotencyKey),
          ),
        )
        .limit(1);
      if (existing) return { booking: existing, reused: true };
    }
    throw error;
  }
}

export async function rescheduleBooking(
  db: Db,
  shopWithSettings: ShopWithSettings,
  booking: BookingRow,
  startsAt: Date,
  newStaffId: string | undefined,
  options: {
    enforcePolicy: boolean;
    allowOutsideHours?: boolean;
    actorUserId?: string | null;
    actorKind: "customer" | "shop_user";
  },
): Promise<BookingRow> {
  const { shop, settings } = shopWithSettings;

  return db.transaction(async (tx) => {
    const [service] = await tx
      .select()
      .from(services)
      .where(
        and(
          eq(services.shopId, shop.id),
          eq(services.id, booking.serviceId),
        ),
      )
      .limit(1);
    if (!service) throw notFound("Service not found.");

    const linked = await loadLinkedBarbers(tx, shop.id, service.id);
    await lockBarbers(
      tx,
      shop.id,
      linked.map((barber) => barber.id),
    );

    const targetStaffId = newStaffId ?? booking.staffId;
    const target = linked.find((barber) => barber.id === targetStaffId);
    if (!target) {
      throw conflict("slot_unavailable", "That barber cannot take this service.");
    }

    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
    const occupiesUntil = new Date(
      endsAt.getTime() + settings.bufferMinutes * 60_000,
    );

    if (options.enforcePolicy) {
      await assertStartAvailable(
        tx,
        shopWithSettings,
        service.id,
        startsAt,
        targetStaffId,
        booking.id,
      );
    } else {
      await assertNoOverlap(
        tx,
        shop.id,
        targetStaffId,
        startsAt,
        occupiesUntil,
        booking.id,
      );
      await assertShopOpen(
        tx,
        shopWithSettings,
        targetStaffId,
        startsAt,
        endsAt,
        Boolean(options.allowOutsideHours),
      );
    }

    /* Tokens are numbered per shop-local day, so a move across days would
     * duplicate an earlier token on the new day. Same-day moves keep theirs. */
    let queueToken: string | undefined;
    if (
      localDateOf(booking.startsAt, shop.timezone) !==
      localDateOf(startsAt, shop.timezone)
    ) {
      const kind = booking.queueToken?.startsWith("W-")
        ? "walkin"
        : booking.queueToken?.startsWith("A-")
          ? "appointment"
          : booking.source === "walk_in" && booking.status === "arrived"
            ? "walkin"
            : "appointment";
      queueToken = await issueQueueToken(
        tx,
        shop.id,
        shop.timezone,
        startsAt,
        kind,
      );
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        staffId: targetStaffId,
        startsAt,
        endsAt,
        occupiesUntil,
        updatedAt: new Date(),
        ...(queueToken ? { queueToken } : {}),
      })
      .where(
        and(eq(bookings.shopId, shop.id), eq(bookings.id, booking.id)),
      )
      .returning();
    if (!updated) throw notFound("Booking not found.");
    const placement = (date: Date) =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: shop.timezone,
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date);
    await addStatusHistory(tx, {
      shopId: shop.id,
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: booking.status,
      changedByKind: options.actorKind,
      changedByUserId: options.actorUserId ?? null,
      note: `Rescheduled from ${placement(booking.startsAt)} to ${placement(startsAt)}`,
    });

    return updated;
  });
}

export async function changeBookingStatus(
  db: Db,
  shopWithSettings: ShopWithSettings,
  booking: BookingRow,
  to: BookingStatus,
  options: {
    actorUserId?: string | null;
    actorKind: "customer" | "shop_user" | "system";
    note?: string | null;
    reason?: string | null;
    /** Completion only: what was actually collected, plus how. */
    chargeCents?: number;
    tipCents?: number;
    paymentMethod?: string;
  },
): Promise<BookingRow> {
  if (!canTransition(booking.status, to)) {
    throw conflict(
      "invalid_transition",
      `A ${booking.status} booking cannot be moved to ${to}.`,
    );
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(bookings)
      .set({
        status: to,
        updatedAt: new Date(),
        ...(to === "cancelled"
          ? {
              cancelledBy: options.actorKind === "customer" ? "customer" : "shop",
              cancelReason: options.reason ?? null,
            }
          : {}),
        ...(to === "completed"
          ? {
              chargeCents: options.chargeCents ?? booking.totalCents,
              tipCents: options.tipCents ?? 0,
              paymentMethod: options.paymentMethod ?? null,
              completedAt: new Date(),
            }
          : {}),
      })
      .where(
        and(
          eq(bookings.shopId, shopWithSettings.shop.id),
          eq(bookings.id, booking.id),
        ),
      )
      .returning();
    if (!updated) throw notFound("Booking not found.");
    await addStatusHistory(tx, {
      shopId: shopWithSettings.shop.id,
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: to,
      changedByKind: options.actorKind,
      changedByUserId: options.actorUserId ?? null,
      note: options.note ?? options.reason ?? null,
    });

    return updated;
  });
}

export async function cancelBookingByCustomer(
  db: DbClient,
  shopWithSettings: ShopWithSettings,
  booking: BookingRow,
  reason?: string | null,
): Promise<BookingRow> {
  if (booking.status !== "pending" && booking.status !== "confirmed") {
    throw conflict("invalid_transition", "This booking can no longer be cancelled.");
  }
  return changeBookingStatus(db, shopWithSettings, booking, "cancelled", {
    actorKind: "customer",
    reason: reason ?? "Cancelled by customer",
  });
}

