import { eq } from "drizzle-orm";
import {
  shopSettings,
  shops,
  type DbClient,
  type Shop,
  type ShopSettingsRow,
} from "@barberbook/db";
import type {
  ShopProfileUpdateInput,
  ShopSettingsUpdateInput,
} from "@barberbook/shared/schemas";
import { notFound } from "../errors";

export type ShopWithSettings = {
  shop: Shop;
  settings: ShopSettingsRow;
};

export async function findShopBySlug(
  db: DbClient,
  slug: string,
): Promise<ShopWithSettings | null> {
  const [row] = await db
    .select({ shop: shops, settings: shopSettings })
    .from(shops)
    .innerJoin(shopSettings, eq(shopSettings.shopId, shops.id))
    .where(eq(shops.slug, slug))
    .limit(1);
  if (!row || !row.settings) return null;
  return { shop: row.shop, settings: row.settings };
}

export async function getShopWithSettings(
  db: DbClient,
  shopId: string,
): Promise<ShopWithSettings> {
  const [row] = await db
    .select({ shop: shops, settings: shopSettings })
    .from(shops)
    .innerJoin(shopSettings, eq(shopSettings.shopId, shops.id))
    .where(eq(shops.id, shopId))
    .limit(1);
  if (!row || !row.settings) throw notFound("Shop not found.");
  return { shop: row.shop, settings: row.settings };
}

export async function updateShopProfile(
  db: DbClient,
  shopId: string,
  input: ShopProfileUpdateInput,
): Promise<Shop> {
  const values: Partial<typeof shops.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) values.name = input.name;
  if (input.description !== undefined) values.description = input.description;
  if (input.logoUrl !== undefined) values.logoUrl = input.logoUrl;
  if (input.accentColor !== undefined) values.accentColor = input.accentColor;
  if (input.addressLine !== undefined) values.addressLine = input.addressLine;
  if (input.city !== undefined) values.city = input.city;
  if (input.latitude !== undefined)
    values.latitude = input.latitude === null ? null : String(input.latitude);
  if (input.longitude !== undefined)
    values.longitude = input.longitude === null ? null : String(input.longitude);
  if (input.phone !== undefined) values.phone = input.phone;
  if (input.whatsappNumber !== undefined)
    values.whatsappNumber = input.whatsappNumber;
  if (input.timezone !== undefined) values.timezone = input.timezone;

  const [updated] = await db
    .update(shops)
    .set(values)
    .where(eq(shops.id, shopId))
    .returning();
  if (!updated) throw notFound("Shop not found.");
  return updated;
}

export async function updateShopSettings(
  db: DbClient,
  shopId: string,
  input: ShopSettingsUpdateInput,
): Promise<ShopSettingsRow> {
  const values: Partial<typeof shopSettings.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (input.bookingMode !== undefined) values.bookingMode = input.bookingMode;
  if (input.slotIntervalMinutes !== undefined)
    values.slotIntervalMinutes = input.slotIntervalMinutes;
  if (input.minNoticeMinutes !== undefined)
    values.minNoticeMinutes = input.minNoticeMinutes;
  if (input.maxAdvanceDays !== undefined)
    values.maxAdvanceDays = input.maxAdvanceDays;
  if (input.bufferMinutes !== undefined)
    values.bufferMinutes = input.bufferMinutes;
  if (input.appointmentFeeCents !== undefined)
    values.appointmentFeeCents = input.appointmentFeeCents;
  if (input.feePolicy !== undefined) values.feePolicy = input.feePolicy;
  if (input.feePolicyText !== undefined)
    values.feePolicyText = input.feePolicyText;
  if (input.allowCustomerCancel !== undefined)
    values.allowCustomerCancel = input.allowCustomerCancel;
  if (input.cancelCutoffMinutes !== undefined)
    values.cancelCutoffMinutes = input.cancelCutoffMinutes;
  if (input.allowCustomerReschedule !== undefined)
    values.allowCustomerReschedule = input.allowCustomerReschedule;
  if (input.rescheduleCutoffMinutes !== undefined)
    values.rescheduleCutoffMinutes = input.rescheduleCutoffMinutes;
  if (input.maxActiveBookingsPerPhone !== undefined)
    values.maxActiveBookingsPerPhone = input.maxActiveBookingsPerPhone;
  if (input.allowWalkIns !== undefined)
    values.allowWalkIns = input.allowWalkIns;

  const [updated] = await db
    .update(shopSettings)
    .set(values)
    .where(eq(shopSettings.shopId, shopId))
    .returning();
  if (!updated) throw notFound("Shop not found.");
  return updated;
}
