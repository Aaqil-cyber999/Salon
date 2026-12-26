import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import {
  availabilityDaysQuerySchema,
  availabilityQuerySchema,
  cancelBookingSchema,
  createBookingSchema,
  lookupBookingByPhoneSchema,
  lookupBookingSchema,
  lookupBookingsByPhoneSchema,
  rescheduleBookingSchema,
  shopSlugParamSchema,
  tokenParamSchema,
} from "@barberbook/shared/schemas";
import { normalizeSriLankanPhone } from "@barberbook/shared";
import { and, eq, ilike, or } from "drizzle-orm";
import { bookings, shops, type DbClient } from "@barberbook/db";
import type { AppContext } from "../context";
import { conflict, notFound, validationError } from "../errors";
import {
  constantTimeEqual,
  normalizeReference,
  randomToken,
  sha256Hex,
} from "../lib/crypto";
import { parseJson, parseParams, parseQuery } from "../lib/validate";
import { clientIp, rateLimit } from "../middleware";
import { verifyTurnstile } from "../lib/turnstile";
import { findShopBySlug, type ShopWithSettings } from "../repos/shop";
import { buildPublicShop } from "../repos/public";
import { getDaySlots, getMonthAvailability } from "../repos/availability";
import {
  canCustomerManage,
  findBookingByReference,
  findBookingById,
  findBookingByTokenHash,
  findBookingsByPhone,
  toBookingView,
  type BookingRecord,
} from "../repos/bookings";
import {
  cancelBookingByCustomer,
  createBooking,
  rescheduleBooking,
} from "../services/booking";
import {
  publishShopQueueUpdate,
  subscribeShopQueueUpdates,
} from "../lib/shop-events";
import {
  assertPhoneVerifiedToken,
  createOtpChallenge,
  sendSmsOtp,
  verifyOtpChallenge,
} from "../lib/sms-otp";

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const shopDirectoryQuerySchema = z
  .object({ q: z.string().trim().max(80).optional() })
  .strict();

const publicWalkInSchema = z
  .object({
    serviceId: z.string().uuid().nullable().optional(),
    staffId: z.string().uuid().nullable().optional(),
    customerName: z.string().trim().min(2).max(80),
    customerPhone: z.string().trim().max(30).optional(),
    idempotencyKey: z.string().trim().max(200).optional(),
  })
  .strict();

const publicRoutes = new Hono<AppContext>();

publicRoutes.use(
  "*",
  rateLimit({ name: "public", limit: 240, windowMs: 60_000 }),
);

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Public shop metadata (row + settings) changes rarely, but every catalogue
 * request used to re-read it before it could even start the availability
 * batch. On a high-latency link that was a full extra round trip per screen.
 * Cache it briefly per isolate. Booking creation opts out so a freshly
 * suspended shop can never accept a booking because of a stale row.
 */
const SHOP_LOOKUP_TTL_MS = 15_000;
const shopLookupCache = new Map<string, { at: number; value: ShopWithSettings }>();

async function loadShopOr404(
  db: DbClient,
  slug: string,
  { fresh = false }: { fresh?: boolean } = {},
) {
  if (!fresh) {
    const hit = shopLookupCache.get(slug);
    if (hit && Date.now() - hit.at < SHOP_LOOKUP_TTL_MS) return hit.value;
  }
  const found = await findShopBySlug(db, slug);
  // Shops awaiting approval are invisible to customers.
  if (!found || found.shop.status === "pending") {
    throw notFound("Shop not found.");
  }
  if (!fresh) shopLookupCache.set(slug, { at: Date.now(), value: found });
  return found;
}

function assertTokenFresh(record: BookingRecord): void {
  const expiresAt = record.booking.startsAt.getTime() + TOKEN_TTL_MS;
  if (Date.now() > expiresAt) {
    throw notFound("This booking link has expired. Ask the shop for help.");
  }
}

publicRoutes.get("/shops", async (c) => {
  const { q } = parseQuery(c, shopDirectoryQuerySchema);
  const { db } = c.get("db");
  const search = q ? `%${escapeLike(q)}%` : null;
  const rows = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      description: shops.description,
      logoUrl: shops.logoUrl,
      addressLine: shops.addressLine,
      city: shops.city,
      phone: shops.phone,
      currency: shops.currency,
    })
    .from(shops)
    .where(
      search
        ? and(
            eq(shops.status, "active"),
            or(ilike(shops.name, search), ilike(shops.city, search)),
          )
        : eq(shops.status, "active"),
    )
    .orderBy(shops.name)
    .limit(30);
  return c.json({ shops: rows });
});

publicRoutes.get("/shops/:slug", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const { db } = c.get("db");
  const shopWithSettings = await loadShopOr404(db, slug);
  const shop = await buildPublicShop(db, shopWithSettings);
  return c.json({ shop });
});

publicRoutes.get("/shops/:slug/queue", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const { sql } = c.get("db");
  const [row] = await sql<{ data: unknown }[]>`
    select public.public_shop_queue(${slug}) as data`;
  return c.json(row?.data ?? {});
});

publicRoutes.post("/shops/:slug/walk-in", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const input = await parseJson(c, publicWalkInSchema);
  const rawPhone = input.customerPhone?.trim() ?? "";
  let phone: string;
  if (rawPhone) {
    const normalized = normalizeSriLankanPhone(rawPhone);
    if (!normalized) throw validationError("Enter a valid Sri Lankan phone number.");
    phone = normalized;
  } else {
    phone = `walkin:${crypto.randomUUID()}`;
  }

  const statusToken = randomToken(32);
  const tokenHash = await sha256Hex(statusToken);
  const { sql } = c.get("db");
  const [row] = await sql<{ data: unknown }[]>`
    select public.create_public_walkin(
      ${slug}, ${input.serviceId ?? null}::uuid, ${input.staffId ?? null}::uuid,
      ${input.customerName}, ${phone}, ${input.idempotencyKey ?? null},
      ${tokenHash}
    ) as data`;
  const data = row?.data as
    | { error?: { code?: string; message?: string } }
    | undefined;
  if (data?.error) {
    const code = data.error.code ?? "validation_error";
    if (code === "not_found") throw notFound(data.error.message ?? "Not found.");
    if (code === "shop_suspended") {
      throw conflict(code, data.error.message ?? "Walk-ins are unavailable.");
    }
    if (code === "walk_ins_disabled") {
      throw conflict("conflict", data.error.message ?? "Walk-ins are off.");
    }
    throw validationError(data.error.message ?? "Could not join the queue.");
  }
  const [shopRow] = await sql<{ id: string }[]>`
    select id from public.shops where slug = ${slug} limit 1`;
  if (shopRow?.id) publishShopQueueUpdate(shopRow.id);
  return c.json({ ...(data as object), statusToken }, 201);
});

const queueEventsParamSchema = z.object({
  shopId: z.string().uuid(),
});

publicRoutes.get("/queue-events/:shopId", (c) => {
  const { shopId } = parseParams(c, queueEventsParamSchema);
  return streamSSE(c, async (stream) => {
    let closed = false;
    let unsubscribe = () => {};
    let heartbeat: ReturnType<typeof setInterval> | undefined;

    await new Promise<void>((resolve) => {
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe();
        resolve();
      };

      stream.onAbort(cleanup);

      unsubscribe = subscribeShopQueueUpdates(shopId, () => {
        if (closed) return;
        void stream
          .writeSSE({
            event: "queue-updated",
            data: JSON.stringify({ updatedAt: new Date().toISOString() }),
          })
          .catch(cleanup);
      });

      // Flush SSE headers immediately so EventSource transitions to OPEN.
      void stream.writeSSE({ event: "connected", data: "" }).catch(cleanup);

      heartbeat = setInterval(() => {
        if (closed) return;
        void stream
          .writeSSE({ event: "ping", data: "" })
          .catch(cleanup);
      }, 25_000);
    });
  });
});

publicRoutes.get("/walk-in/:token", async (c) => {
  const { token } = parseParams(c, tokenParamSchema);
  const tokenHash = await sha256Hex(token);
  const { sql } = c.get("db");
  const [row] = await sql<{ data: unknown }[]>`
    select public.public_walkin_status(${tokenHash}) as data`;
  const data = row?.data as
    | { error?: { code?: string; message?: string } }
    | undefined;
  if (data?.error) {
    throw notFound(data.error.message ?? "Queue ticket not found.");
  }
  return c.json(data ?? {});
});

publicRoutes.get("/shops/:slug/availability", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const query = parseQuery(c, availabilityQuerySchema);
  const { db } = c.get("db");
  const shopWithSettings = await loadShopOr404(db, slug);
  if (shopWithSettings.shop.status !== "active") {
    throw conflict("shop_suspended", "This shop is not taking bookings right now.");
  }
  const { slots } = await getDaySlots(
    db,
    shopWithSettings,
    query.serviceId,
    query.date,
    query.staffId ?? null,
  );
  return c.json({
    date: query.date,
    timeZone: shopWithSettings.shop.timezone,
    slots,
  });
});

publicRoutes.get("/shops/:slug/availability/days", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const query = parseQuery(c, availabilityDaysQuerySchema);
  const { db } = c.get("db");
  const shopWithSettings = await loadShopOr404(db, slug);
  if (shopWithSettings.shop.status !== "active") {
    throw conflict("shop_suspended", "This shop is not taking bookings right now.");
  }
  const dates = await getMonthAvailability(
    db,
    shopWithSettings,
    query.serviceId,
    query.month,
    query.staffId ?? null,
  );
  return c.json({ month: query.month, dates });
});

publicRoutes.post("/shops/:slug/bookings", async (c) => {
  const { slug } = parseParams(c, shopSlugParamSchema);
  const input = await parseJson(c, createBookingSchema);
  const { db } = c.get("db");
  const shopWithSettings = await loadShopOr404(db, slug, { fresh: true });
  if (shopWithSettings.shop.status !== "active") {
    throw conflict("shop_suspended", "This shop is not taking bookings right now.");
  }

  await verifyTurnstile(input.turnstileToken, c.env, clientIp(c.req.raw.headers));

  const phone = normalizeSriLankanPhone(input.customerPhone);
  if (!phone) throw validationError("Enter a valid Sri Lankan phone number.");
  await assertPhoneVerifiedToken(c.env, input.phoneVerifiedToken, phone, "booking");

  const idempotencyKey = c.req.header("Idempotency-Key")?.slice(0, 200) ?? null;
  const result = await createBooking(db, shopWithSettings, {
    serviceId: input.serviceId,
    staffId: input.staffId ?? null,
    startsAt: new Date(input.startsAt),
    customerName: input.customerName,
    customerPhoneE164: phone,
    customerEmail: input.customerEmail ?? null,
    customerNote: input.customerNote ?? null,
    idempotencyKey,
    source: "online",
    enforcePolicy: true,
  });

  const record = await findBookingById(
    db,
    shopWithSettings.shop.id,
    result.booking.id,
  );
  if (!record) throw notFound("Booking not found.");

  publishShopQueueUpdate(shopWithSettings.shop.id);

  return c.json(
    {
      reference: result.booking.reference,
      manageToken: result.manageToken ?? null,
      reused: result.reused,
      booking: toBookingView(record),
    },
    201,
  );
});

async function loadByToken(c: {
  get: (key: "db") => AppContext["Variables"]["db"];
}, token: string) {
  const hash = await sha256Hex(token);
  const record = await findBookingByTokenHash(c.get("db").db, hash);
  if (!record) throw notFound("Booking not found.");
  assertTokenFresh(record);
  return record;
}

publicRoutes.get("/bookings/:token", async (c) => {
  const { token } = parseParams(c, tokenParamSchema);
  const record = await loadByToken(c, token);
  return c.json({ booking: toBookingView(record) });
});

function cancellationBlocker(
  record: BookingRecord,
  action: "cancel" | "reschedule",
): void {
  const view = canCustomerManage(record.booking, record.settings);
  const allowed = action === "cancel" ? view.canCancel : view.canReschedule;
  if (allowed) return;

  if (record.booking.status !== "pending" && record.booking.status !== "confirmed") {
    throw conflict(
      "conflict",
      `This booking is ${record.booking.status.replace("_", " ")} and can no longer be changed online.`,
    );
  }
  const enabled =
    action === "cancel"
      ? record.settings.allowCustomerCancel
      : record.settings.allowCustomerReschedule;
  if (!enabled) {
    throw conflict(
      "conflict",
      `The shop does not allow online ${action === "cancel" ? "cancellation" : "rescheduling"}. Please call the shop.`,
    );
  }
  throw conflict(
    "conflict",
    `The online ${action === "cancel" ? "cancellation" : "rescheduling"} window has passed. Please call the shop.`,
  );
}

publicRoutes.post("/bookings/:token/cancel", async (c) => {
  const { token } = parseParams(c, tokenParamSchema);
  const input = await parseJson(c, cancelBookingSchema);
  const record = await loadByToken(c, token);
  cancellationBlocker(record, "cancel");
  const { db } = c.get("db");
  await cancelBookingByCustomer(
    db,
    { shop: record.shop, settings: record.settings },
    record.booking,
    input.reason ?? null,
  );
  const fresh = await findBookingByTokenHash(db, await sha256Hex(token));
  if (!fresh) throw notFound("Booking not found.");
  publishShopQueueUpdate(record.shop.id);
  return c.json({ booking: toBookingView(fresh) });
});

publicRoutes.post("/bookings/:token/reschedule", async (c) => {
  const { token } = parseParams(c, tokenParamSchema);
  const input = await parseJson(c, rescheduleBookingSchema);
  const record = await loadByToken(c, token);
  cancellationBlocker(record, "reschedule");
  const { db } = c.get("db");
  await rescheduleBooking(
    db,
    { shop: record.shop, settings: record.settings },
    record.booking,
    new Date(input.startsAt),
    input.staffId ?? undefined,
    { enforcePolicy: true, actorKind: "customer" },
  );
  const fresh = await findBookingByTokenHash(db, await sha256Hex(token));
  if (!fresh) throw notFound("Booking not found.");
  publishShopQueueUpdate(record.shop.id);
  return c.json({ booking: toBookingView(fresh) });
});

publicRoutes.post(
  "/bookings/lookup",
  rateLimit({ name: "lookup", limit: 8, windowMs: 10 * 60_000 }),
  async (c) => {
    const input = await parseJson(c, lookupBookingSchema);
    await verifyTurnstile(input.turnstileToken, c.env, clientIp(c.req.raw.headers));
    const { db } = c.get("db");
    const shopWithSettings = await loadShopOr404(db, input.slug);
    const phone = normalizeSriLankanPhone(input.phone);
    if (!phone) throw notFound("We could not find a booking with those details.");

    const record = await findBookingByReference(
      db,
      shopWithSettings.shop.id,
      normalizeReference(input.reference),
    );
    if (
      !record ||
      !constantTimeEqual(record.booking.customerPhoneE164, phone)
    ) {
      throw notFound("We could not find a booking with those details.");
    }

    const token = randomToken(32);
    await db
      .update(bookings)
      .set({ manageTokenHash: await sha256Hex(token), updatedAt: new Date() })
      .where(
        and(
          eq(bookings.shopId, shopWithSettings.shop.id),
          eq(bookings.id, record.booking.id),
        ),
      );

    const fresh = await findBookingByTokenHash(db, await sha256Hex(token));
    if (!fresh) throw notFound("Booking not found.");
    return c.json({ manageToken: token, booking: toBookingView(fresh) });
  },
);

/* Phone-only lookup is read-only: a short summary with no reference, customer
 * details or manage token. Opening a booking needs its reference too. */
publicRoutes.post(
  "/bookings/lookup-by-phone",
  rateLimit({ name: "lookup-phone", limit: 8, windowMs: 10 * 60_000 }),
  async (c) => {
    const input = await parseJson(c, lookupBookingsByPhoneSchema);
    await verifyTurnstile(input.turnstileToken, c.env, clientIp(c.req.raw.headers));
    const phone = normalizeSriLankanPhone(input.phone);
    if (!phone) return c.json({ bookings: [] });
    await assertPhoneVerifiedToken(c.env, input.phoneVerifiedToken, phone, "lookup");

    const { db } = c.get("db");
    const since = new Date(Date.now() - 30 * 24 * 60 * 60_000);
    const records = await findBookingsByPhone(db, phone, since);

    return c.json({
      bookings: records.map((record) => ({
        shopSlug: record.shop.slug,
        shopName: record.shop.name,
        timezone: record.shop.timezone,
        serviceName: record.booking.serviceName,
        staffName: record.staffName,
        startsAt: record.booking.startsAt.toISOString(),
        status: record.booking.status,
      })),
    });
  },
);

/* Phone + reference: the pair needed to open (and therefore manage) a booking. */
publicRoutes.post(
  "/bookings/lookup-by-phone/claim",
  rateLimit({ name: "lookup-phone", limit: 8, windowMs: 10 * 60_000 }),
  async (c) => {
    const input = await parseJson(c, lookupBookingByPhoneSchema);
    await verifyTurnstile(input.turnstileToken, c.env, clientIp(c.req.raw.headers));
    const phone = normalizeSriLankanPhone(input.phone);
    if (!phone) throw notFound("We could not find a booking with those details.");
    await assertPhoneVerifiedToken(c.env, input.phoneVerifiedToken, phone, "lookup");

    const { db } = c.get("db");
    const since = new Date(Date.now() - 30 * 24 * 60 * 60_000);
    const records = await findBookingsByPhone(db, phone, since);
    const reference = normalizeReference(input.reference);
    const record = records.find((row) => row.booking.reference === reference);
    if (!record) {
      throw notFound("We could not find a booking with those details.");
    }

    const token = randomToken(32);
    await db
      .update(bookings)
      .set({ manageTokenHash: await sha256Hex(token), updatedAt: new Date() })
      .where(
        and(
          eq(bookings.shopId, record.shop.id),
          eq(bookings.id, record.booking.id),
        ),
      );

    return c.json({
      manageToken: token,
      shopSlug: record.shop.slug,
      booking: toBookingView(record),
    });
  },
);

const otpSendSchema = z
  .object({
    phone: z.string().trim().min(7).max(30),
    purpose: z.enum(["booking", "lookup"]),
  })
  .strict();

const otpVerifySchema = z
  .object({
    otpToken: z.string().trim().min(10).max(2048),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
    purpose: z.enum(["booking", "lookup"]),
  })
  .strict();

publicRoutes.post(
  "/otp/send",
  rateLimit({ name: "otp-send", limit: 6, windowMs: 10 * 60_000 }),
  async (c) => {
    const input = await parseJson(c, otpSendSchema);
    const phone = normalizeSriLankanPhone(input.phone);
    if (!phone) throw validationError("Enter a valid Sri Lankan phone number.");
    const challenge = await createOtpChallenge(c.env, phone, input.purpose);
    const sent = await sendSmsOtp(c.env, phone, challenge.code);
    return c.json({
      otpToken: challenge.otpToken,
      expiresInSeconds: challenge.expiresInSeconds,
      ...(sent.devCode ? { devCode: sent.devCode } : {}),
    });
  },
);

publicRoutes.post(
  "/otp/verify",
  rateLimit({ name: "otp-verify", limit: 12, windowMs: 10 * 60_000 }),
  async (c) => {
    const input = await parseJson(c, otpVerifySchema);
    const result = await verifyOtpChallenge(
      c.env,
      input.otpToken,
      input.code,
      input.purpose,
    );
    return c.json(result);
  },
);

export default publicRoutes;
