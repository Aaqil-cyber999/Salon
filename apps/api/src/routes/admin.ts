import { Hono } from "hono";
import { z } from "zod";
import {
  adminShopCreateSchema,
  adminShopPhotoSchema,
  adminShopStatusSchema,
  adminShopsQuerySchema,
  adminBookingsQuerySchema,
  bookingStatusUpdateSchema,
  shopSettingsUpdateSchema,
} from "@barberbook/shared/schemas";
import type { AppContext } from "../context";
import { notFound, validationError } from "../errors";
import { parseJson, parseParams, parseQuery } from "../lib/validate";
import { requireAuth, requirePlatformAdmin } from "../middleware";
import {
  createAdminShop,
  findProfileByEmail,
  getAdminShop,
  getAdminStats,
  listAdminShops,
  setShopStatus,
  type AdminShopSummary,
} from "../repos/admin";
import {
  findBookingById,
  findBookingByIdAnyShop,
  listAdminBookings,
  toBookingView,
} from "../repos/bookings";
import { changeBookingStatus } from "../services/booking";
import type { Shop } from "@barberbook/db";
import { updateShopProfile, updateShopSettings } from "../repos/shop";

const adminRoutes = new Hono<AppContext>();

adminRoutes.use("*", requireAuth, requirePlatformAdmin);

const idParamSchema = z.object({ id: z.string().uuid() }).strict();

function serializeShop(shop: Shop) {
  return {
    ...shop,
    latitude: shop.latitude === null ? null : Number(shop.latitude),
    longitude: shop.longitude === null ? null : Number(shop.longitude),
  };
}

function serializeSummary(summary: AdminShopSummary) {
  return {
    ...summary,
    shop: serializeShop(summary.shop),
  };
}

adminRoutes.get("/shops", async (c) => {
  const query = parseQuery(c, adminShopsQuerySchema);
  const shops = await listAdminShops(c.get("db").db, query);
  return c.json({ shops: shops.map(serializeSummary) });
});

adminRoutes.get("/shops/:id", async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const summary = await getAdminShop(c.get("db").db, id);
  return c.json(serializeSummary(summary));
});

adminRoutes.post("/shops", async (c) => {
  const input = await parseJson(c, adminShopCreateSchema);
  const db = c.get("db").db;
  const owner = await findProfileByEmail(db, input.ownerEmail);
  if (!owner) {
    throw validationError(
      "That owner email has not signed up yet. Ask them to sign in once, then try again.",
    );
  }
  const shop = await createAdminShop(db, input, owner);
  return c.json({ shop: serializeShop(shop) }, 201);
});

adminRoutes.patch("/shops/:id/status", async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, adminShopStatusSchema);
  const shop = await setShopStatus(
    c.get("db").db,
    id,
    input.status,
    input.reason,
  );
  return c.json({ shop: serializeShop(shop) });
});

/** Platform admins may override any booking rule for any shop. */
adminRoutes.patch("/shops/:id/settings", async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, shopSettingsUpdateSchema);
  const db = c.get("db").db;
  await getAdminShop(db, id);
  const settings = await updateShopSettings(db, id, input);
  return c.json({ settings });
});

/** The uploaded file lives in Supabase Storage; this stores its public URL. */
adminRoutes.patch("/shops/:id/photo", async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, adminShopPhotoSchema);
  const db = c.get("db").db;
  await getAdminShop(db, id);
  const shop = await updateShopProfile(db, id, { logoUrl: input.logoUrl });
  return c.json({ shop: serializeShop(shop) });
});

adminRoutes.get("/stats", async (c) => {
  const stats = await getAdminStats(c.get("db").db);
  return c.json({ stats });
});

/* ------------------------------------------------------------------ */
/* Platform-wide appointments                                         */
/* ------------------------------------------------------------------ */

adminRoutes.get("/bookings", async (c) => {
  const query = parseQuery(c, adminBookingsQuerySchema);
  const items = await listAdminBookings(c.get("db").db, {
    shopId: query.shopId,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    status: query.status,
    limit: query.limit,
  });
  return c.json({
    bookings: items.map((record) =>
      toBookingView(record, { includeInternal: true }),
    ),
  });
});

adminRoutes.patch("/bookings/:id/status", async (c) => {
  const { id } = parseParams(c, idParamSchema);
  const input = await parseJson(c, bookingStatusUpdateSchema);
  const record = await findBookingByIdAnyShop(c.get("db").db, id);
  if (!record) throw notFound("Booking not found.");

  const updated = await changeBookingStatus(
    c.get("db").db,
    { shop: record.shop, settings: record.settings },
    record.booking,
    input.to,
    {
      actorUserId: c.get("userId"),
      actorKind: "shop_user",
      reason: input.reason ?? null,
      chargeCents: input.chargeCents,
      tipCents: input.tipCents,
      paymentMethod: input.paymentMethod,
    },
  );
  const fresh = await findBookingById(c.get("db").db, record.shop.id, id);
  return c.json({
    booking: toBookingView(fresh ?? { ...record, booking: updated }, {
      includeInternal: true,
    }),
  });
});

export default adminRoutes;
