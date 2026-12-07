import { config } from "dotenv";
import { and, eq, isNull } from "drizzle-orm";
import {
  bookings,
  createDatabase,
  customers,
  profiles,
  services,
  shopMembers,
  shopSettings,
  shops,
  staff,
  staffServices,
  workingHours,
} from "./index";

config();

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const PLACEHOLDER_OWNER_ID = "00000000-0000-4000-8000-000000000001";
const PLACEHOLDER_OWNER_EMAIL = "owner@barberbook.lk";
const SLUG = "ceylon-fade";

type ServiceSeed = {
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
};

const SERVICE_SEEDS: ServiceSeed[] = [
  {
    name: "Classic Cut",
    description: "Consultation, scissor cut and a clean finish.",
    durationMinutes: 30,
    priceCents: 150_000,
  },
  {
    name: "Skin Fade",
    description: "Sharp fade with a razor-finished edge.",
    durationMinutes: 45,
    priceCents: 220_000,
  },
  {
    name: "Beard Trim",
    description: "Shape, line-up and beard oil.",
    durationMinutes: 20,
    priceCents: 80_000,
  },
  {
    name: "Cut & Beard",
    description: "The full reset: haircut plus beard sculpt.",
    durationMinutes: 60,
    priceCents: 300_000,
  },
  {
    name: "Kids Cut",
    description: "Patient, quick cut for under-12s.",
    durationMinutes: 25,
    priceCents: 120_000,
  },
];

/** Sri Lanka is UTC+05:30 all year, so local wall-clock maths is stable. */
function colomboMidnightUtc(offsetDays = 0): number {
  const now = new Date();
  const local = new Date(now.getTime() + 330 * 60_000);
  return (
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate(),
    ) -
    330 * 60_000 +
    offsetDays * 24 * 60 * 60_000
  );
}

function localInstant(offsetDays: number, minutes: number): Date {
  return new Date(colomboMidnightUtc(offsetDays) + minutes * 60_000);
}

async function main() {
  const handle = createDatabase(DATABASE_URL as string);
  const db = handle.db;

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(profiles)
        .values({
          id: PLACEHOLDER_OWNER_ID,
          email: PLACEHOLDER_OWNER_EMAIL,
          fullName: "Demo Owner",
        })
        .onConflictDoNothing();

      const [shop] = await tx
        .insert(shops)
        .values({
          slug: SLUG,
          name: "Ceylon Fade Studio",
          description:
            "A neighbourhood barbershop in Colombo 05. Walk in sharp, walk out sharper.",
          accentColor: "#0E7A5F",
          addressLine: "42 Wijaya Road",
          city: "Colombo 05",
          phone: "+94 11 555 0142",
          whatsappNumber: "+94 77 555 0142",
          timezone: "Asia/Colombo",
          currency: "LKR",
          latitude: "6.890000",
          longitude: "79.860000",
        })
        .onConflictDoUpdate({
          target: shops.slug,
          set: {
            name: "Ceylon Fade Studio",
            description:
              "A neighbourhood barbershop in Colombo 05. Walk in sharp, walk out sharper.",
            accentColor: "#0E7A5F",
            addressLine: "42 Wijaya Road",
            city: "Colombo 05",
            phone: "+94 11 555 0142",
            whatsappNumber: "+94 77 555 0142",
            updatedAt: new Date(),
          },
        })
        .returning();
      if (!shop) throw new Error("Failed to seed shop");

      await tx
        .insert(shopSettings)
        .values({
          shopId: shop.id,
          bookingMode: "auto",
          slotIntervalMinutes: 15,
          minNoticeMinutes: 60,
          maxAdvanceDays: 30,
          bufferMinutes: 5,
          appointmentFeeCents: 0,
          feePolicy: "unspecified",
          feePolicyText: null,
          allowCustomerCancel: true,
          cancelCutoffMinutes: 120,
          allowCustomerReschedule: true,
          rescheduleCutoffMinutes: 180,
          maxActiveBookingsPerPhone: 2,
        })
        .onConflictDoUpdate({
          target: shopSettings.shopId,
          set: {
            bookingMode: "auto",
            slotIntervalMinutes: 15,
            minNoticeMinutes: 60,
            maxAdvanceDays: 30,
            bufferMinutes: 5,
            appointmentFeeCents: 0,
            allowCustomerCancel: true,
            cancelCutoffMinutes: 120,
            allowCustomerReschedule: true,
            rescheduleCutoffMinutes: 180,
            maxActiveBookingsPerPhone: 2,
            updatedAt: new Date(),
          },
        });

      const [member] = await tx
        .insert(shopMembers)
        .values({
          shopId: shop.id,
          userId: PLACEHOLDER_OWNER_ID,
          role: "owner",
        })
        .onConflictDoUpdate({
          target: [shopMembers.shopId, shopMembers.userId],
          set: { role: "owner", isActive: true },
        })
        .returning();
      if (!member) throw new Error("Failed to seed owner membership");

      // Opening hours: Monday–Saturday 09:00–20:00, Sunday 10:00–16:00.
      await tx
        .delete(workingHours)
        .where(
          and(eq(workingHours.shopId, shop.id), isNull(workingHours.staffId)),
        );
      const shopWindows = [1, 2, 3, 4, 5, 6].map((weekday) => ({
        shopId: shop.id,
        staffId: null,
        weekday,
        startMinute: 9 * 60,
        endMinute: 20 * 60,
      }));
      shopWindows.push({
        shopId: shop.id,
        staffId: null,
        weekday: 7,
        startMinute: 10 * 60,
        endMinute: 16 * 60,
      });
      await tx.insert(workingHours).values(shopWindows);

      const [ownedStaff] = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(and(eq(staff.shopId, shop.id), eq(staff.memberId, member.id)))
        .limit(1);
      let ownerStaffId: string;
      if (ownedStaff) {
        await tx
          .update(staff)
          .set({ displayName: "Demo Owner", isActive: true, sortOrder: 0 })
          .where(eq(staff.id, ownedStaff.id));
        ownerStaffId = ownedStaff.id;
      } else {
        const [created] = await tx
          .insert(staff)
          .values({
            shopId: shop.id,
            memberId: member.id,
            displayName: "Demo Owner",
            sortOrder: 0,
          })
          .returning();
        if (!created) throw new Error("Failed to seed owner barber");
        ownerStaffId = created.id;
      }

      const barberSeeds = [
        { name: "Nuwan Perera", sortOrder: 1 },
        { name: "Kasun Silva", sortOrder: 2 },
      ];
      const barberIds: string[] = [];
      for (const barber of barberSeeds) {
        const [existing] = await tx
          .select({ id: staff.id })
          .from(staff)
          .where(
            and(
              eq(staff.shopId, shop.id),
              eq(staff.displayName, barber.name),
            ),
          )
          .limit(1);
        if (existing) {
          await tx
            .update(staff)
            .set({ isActive: true, sortOrder: barber.sortOrder })
            .where(eq(staff.id, existing.id));
          barberIds.push(existing.id);
        } else {
          const [created] = await tx
            .insert(staff)
            .values({
              shopId: shop.id,
              displayName: barber.name,
              sortOrder: barber.sortOrder,
            })
            .returning();
          if (created) barberIds.push(created.id);
        }
      }
      if (!barberIds.length) throw new Error("Failed to seed barbers");

      const allBarbers = [ownerStaffId, ...barberIds];
      for (const staffId of allBarbers) {
        await tx
          .delete(workingHours)
          .where(
            and(
              eq(workingHours.shopId, shop.id),
              eq(workingHours.staffId, staffId),
            ),
          );
        await tx.insert(workingHours).values(
          [1, 2, 3, 4, 5, 6].map((weekday) => ({
            shopId: shop.id,
            staffId,
            weekday,
            startMinute: 9 * 60,
            endMinute: 18 * 60,
          })),
        );
      }

      const serviceIds: string[] = [];
      for (const [index, seed] of SERVICE_SEEDS.entries()) {
        const [existing] = await tx
          .select({ id: services.id })
          .from(services)
          .where(
            and(eq(services.shopId, shop.id), eq(services.name, seed.name)),
          )
          .limit(1);
        if (existing) {
          await tx
            .update(services)
            .set({
              description: seed.description,
              durationMinutes: seed.durationMinutes,
              priceCents: seed.priceCents,
              isActive: true,
              sortOrder: index,
              updatedAt: new Date(),
            })
            .where(eq(services.id, existing.id));
          serviceIds.push(existing.id);
        } else {
          const [created] = await tx
            .insert(services)
            .values({
              shopId: shop.id,
              name: seed.name,
              description: seed.description,
              durationMinutes: seed.durationMinutes,
              priceCents: seed.priceCents,
              isActive: true,
              sortOrder: index,
            })
            .returning();
          if (created) serviceIds.push(created.id);
        }
      }

      await tx.delete(staffServices).where(eq(staffServices.shopId, shop.id));
      const links = allBarbers.flatMap((staffId) =>
        serviceIds.map((serviceId) => ({ shopId: shop.id, staffId, serviceId })),
      );
      await tx.insert(staffServices).values(links);

      // Two sample upcoming bookings so the dashboard is not empty.
      const demoCustomers = [
        { name: "Amara Fernando", phone: "+94771234567" },
        { name: "Dilan Jayasinghe", phone: "+94777654321" },
      ];
      for (const [index, demo] of demoCustomers.entries()) {
        const [customer] = await tx
          .insert(customers)
          .values({
            shopId: shop.id,
            fullName: demo.name,
            phoneE164: demo.phone,
            lastBookingAt: localInstant(1, 10 * 60),
          })
          .onConflictDoUpdate({
            target: [customers.shopId, customers.phoneE164],
            set: { fullName: demo.name, lastBookingAt: localInstant(1, 10 * 60) },
          })
          .returning();
        if (!customer) continue;

        const serviceIndex = index === 0 ? 1 : 0;
        const service = SERVICE_SEEDS[serviceIndex];
        if (!service) continue;
        const serviceId = serviceIds[serviceIndex];
        if (!serviceId) continue;
        const startsAt = localInstant(1, index === 0 ? 10 * 60 : 14 * 60);
        const endsAt = new Date(
          startsAt.getTime() + service.durationMinutes * 60_000,
        );
        const occupiesUntil = new Date(endsAt.getTime() + 5 * 60_000);

        await tx
          .insert(bookings)
          .values({
            shopId: shop.id,
            reference: `DEMO${index + 1}`,
            staffId: barberIds[index] ?? ownerStaffId,
            serviceId,
            customerId: customer.id,
            customerName: demo.name,
            customerPhoneE164: demo.phone,
            startsAt,
            endsAt,
            occupiesUntil,
            status: index === 0 ? "confirmed" : "pending",
            source: "online",
            serviceName: service.name,
            durationMinutes: service.durationMinutes,
            servicePriceCents: service.priceCents,
            appointmentFeeCents: 0,
            totalCents: service.priceCents,
            customerNote:
              index === 0 ? "Please keep the top long." : null,
          })
          .onConflictDoUpdate({
            target: [bookings.shopId, bookings.reference],
            set: {
              startsAt,
              endsAt,
              occupiesUntil,
              status: index === 0 ? "confirmed" : "pending",
              updatedAt: new Date(),
            },
          });
      }

      console.log(
        `Seeded demo shop "${shop.name}" at /${shop.slug} (shop ${shop.id}).`,
      );
      console.log(
        `Placeholder owner: ${PLACEHOLDER_OWNER_EMAIL}. Sign up with your real email, then run "npm run db:attach-owner -- you@example.com".`,
      );
    });
  } finally {
    await handle.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
