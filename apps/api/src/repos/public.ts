import { and, eq } from "drizzle-orm";
import {
  services,
  staff,
  staffServices,
  workingHours,
  type DbClient,
} from "@barberbook/db";
import { isNull } from "drizzle-orm";
import type { PublicShop } from "@barberbook/shared";
import type { ShopWithSettings } from "./shop";

/**
 * Builds the customer-facing shop payload. Suspended shops are still
 * returned (with their status) so the UI can explain the situation, but
 * booking creation rejects them.
 */
export async function buildPublicShop(
  db: DbClient,
  { shop, settings }: ShopWithSettings,
): Promise<PublicShop> {
  const [serviceRows, staffRows, linkRows, hourRows] = await Promise.all([
    db
      .select()
      .from(services)
      .where(and(eq(services.shopId, shop.id), eq(services.isActive, true)))
      .orderBy(services.sortOrder, services.name),
    db
      .select()
      .from(staff)
      .where(and(eq(staff.shopId, shop.id), eq(staff.isActive, true)))
      .orderBy(staff.sortOrder, staff.displayName),
    db.select().from(staffServices).where(eq(staffServices.shopId, shop.id)),
    db
      .select({
        weekday: workingHours.weekday,
        startMinute: workingHours.startMinute,
        endMinute: workingHours.endMinute,
      })
      .from(workingHours)
      .where(
        and(
          eq(workingHours.shopId, shop.id),
          isNull(workingHours.staffId),
        ),
      )
      .orderBy(workingHours.weekday, workingHours.startMinute),
  ]);

  const activeStaffIds = new Set(staffRows.map((row) => row.id));
  const serviceStaff = new Map<string, string[]>();
  for (const link of linkRows) {
    if (!activeStaffIds.has(link.staffId)) continue;
    const list = serviceStaff.get(link.serviceId) ?? [];
    list.push(link.staffId);
    serviceStaff.set(link.serviceId, list);
  }

  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    description: shop.description,
    logoUrl: shop.logoUrl,
    accentColor: shop.accentColor,
    addressLine: shop.addressLine,
    city: shop.city,
    latitude: shop.latitude === null ? null : Number(shop.latitude),
    longitude: shop.longitude === null ? null : Number(shop.longitude),
    phone: shop.phone,
    whatsappNumber: shop.whatsappNumber,
    timezone: shop.timezone,
    currency: shop.currency,
    status: shop.status,
    bookingMode: settings.bookingMode,
    feePolicy: settings.feePolicy,
    feePolicyText: settings.feePolicyText,
    appointmentFeeCents: settings.appointmentFeeCents,
    slotIntervalMinutes: settings.slotIntervalMinutes,
    minNoticeMinutes: settings.minNoticeMinutes,
    maxAdvanceDays: settings.maxAdvanceDays,
    bufferMinutes: settings.bufferMinutes,
    allowCustomerCancel: settings.allowCustomerCancel,
    cancelCutoffMinutes: settings.cancelCutoffMinutes,
    allowCustomerReschedule: settings.allowCustomerReschedule,
    rescheduleCutoffMinutes: settings.rescheduleCutoffMinutes,
    allowWalkIns: settings.allowWalkIns,
    services: serviceRows.map((service) => {
      const fee = service.appointmentFeeCents ?? settings.appointmentFeeCents;
      return {
        id: service.id,
        name: service.name,
        description: service.description,
        durationMinutes: service.durationMinutes,
        priceCents: service.priceCents,
        appointmentFeeCents: fee,
        totalCents: service.priceCents + fee,
        sortOrder: service.sortOrder,
        staffIds: (serviceStaff.get(service.id) ?? []).sort(),
      };
    }),
    staff: staffRows.map((barber) => ({
      id: barber.id,
      displayName: barber.displayName,
      photoUrl: barber.photoUrl,
      sortOrder: barber.sortOrder,
    })),
    workingHours: hourRows,
  };
}
