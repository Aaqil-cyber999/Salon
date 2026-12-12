import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  bookings,
  profiles,
  services,
  shopMembers,
  staff,
  staffServices,
  type DbClient,
  type ServiceRow,
  type StaffRow,
} from "@barberbook/db";
import type {
  ServiceInput,
  ServiceUpdateInput,
  StaffInput,
  StaffUpdateInput,
} from "@barberbook/shared/schemas";
import { notFound, validationError } from "../errors";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

export type StaffWithServices = StaffRow & { serviceIds: string[] };

export async function listServices(
  db: DbClient,
  shopId: string,
  activeOnly = false,
): Promise<ServiceRow[]> {
  return db
    .select()
    .from(services)
    .where(
      and(
        eq(services.shopId, shopId),
        activeOnly ? eq(services.isActive, true) : undefined,
      ),
    )
    .orderBy(asc(services.sortOrder), asc(services.name));
}

export async function createService(
  db: DbClient,
  shopId: string,
  input: ServiceInput,
): Promise<ServiceRow> {
  const [row] = await db
    .insert(services)
    .values({
      shopId,
      name: input.name,
      description: input.description ?? null,
      durationMinutes: input.durationMinutes,
      priceCents: input.priceCents,
      appointmentFeeCents: input.appointmentFeeCents ?? null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning();
  if (!row) throw new Error("Failed to create service");
  return row;
}

export async function updateService(
  db: DbClient,
  shopId: string,
  serviceId: string,
  input: ServiceUpdateInput,
): Promise<ServiceRow> {
  const values: Partial<typeof services.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (input.name !== undefined) values.name = input.name;
  if (input.description !== undefined) values.description = input.description;
  if (input.durationMinutes !== undefined)
    values.durationMinutes = input.durationMinutes;
  if (input.priceCents !== undefined) values.priceCents = input.priceCents;
  if (input.appointmentFeeCents !== undefined)
    values.appointmentFeeCents = input.appointmentFeeCents;
  if (input.isActive !== undefined) values.isActive = input.isActive;
  if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

  const [row] = await db
    .update(services)
    .set(values)
    .where(and(eq(services.shopId, shopId), eq(services.id, serviceId)))
    .returning();
  if (!row) throw notFound("Service not found.");
  return row;
}

/**
 * Services referenced by bookings are soft-deactivated so history never
 * points at a missing row.
 */
export async function removeService(
  db: DbClient,
  shopId: string,
  serviceId: string,
): Promise<{ deactivated: boolean }> {
  const [existing] = await db
    .select({ id: services.id })
    .from(services)
    .where(and(eq(services.shopId, shopId), eq(services.id, serviceId)))
    .limit(1);
  if (!existing) throw notFound("Service not found.");

  const [usage] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(bookings)
    .where(
      and(eq(bookings.shopId, shopId), eq(bookings.serviceId, serviceId)),
    );

  if (Number(usage?.total ?? 0) > 0) {
    await db
      .update(services)
      .set({ isActive: false, updatedAt: new Date() })
      .where(and(eq(services.shopId, shopId), eq(services.id, serviceId)));
    return { deactivated: true };
  }

  await db
    .delete(services)
    .where(and(eq(services.shopId, shopId), eq(services.id, serviceId)));
  return { deactivated: false };
}

export async function listStaff(
  db: DbClient,
  shopId: string,
  activeOnly = false,
): Promise<StaffWithServices[]> {
  const rows = await db
    .select()
    .from(staff)
    .where(
      and(
        eq(staff.shopId, shopId),
        activeOnly ? eq(staff.isActive, true) : undefined,
      ),
    )
    .orderBy(asc(staff.sortOrder), asc(staff.displayName));

  const links = await db
    .select()
    .from(staffServices)
    .where(eq(staffServices.shopId, shopId));

  const byStaff = new Map<string, string[]>();
  for (const link of links) {
    const list = byStaff.get(link.staffId) ?? [];
    list.push(link.serviceId);
    byStaff.set(link.staffId, list);
  }

  return rows.map((row) => ({
    ...row,
    serviceIds: byStaff.get(row.id) ?? [],
  }));
}

async function assertServiceIds(
  db: DbClient,
  shopId: string,
  serviceIds: string[],
): Promise<void> {
  if (serviceIds.length === 0) return;
  const found = await db
    .select({ id: services.id })
    .from(services)
    .where(
      and(eq(services.shopId, shopId), inArray(services.id, serviceIds)),
    );
  if (found.length !== new Set(serviceIds).size) {
    throw validationError("One of those services does not belong to this shop.");
  }
}

export async function setStaffServices(
  db: DbClient,
  shopId: string,
  staffId: string,
  serviceIds: string[],
): Promise<void> {
  const [barber] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.id, staffId)))
    .limit(1);
  if (!barber) throw notFound("Barber not found.");
  await assertServiceIds(db, shopId, serviceIds);

  await db
    .delete(staffServices)
    .where(
      and(
        eq(staffServices.shopId, shopId),
        eq(staffServices.staffId, staffId),
      ),
    );
  const unique = [...new Set(serviceIds)];
  if (unique.length > 0) {
    await db.insert(staffServices).values(
      unique.map((serviceId) => ({ shopId, staffId, serviceId })),
    );
  }
}

/**
 * Creates an auth user via Supabase signup API, then confirms the email
 * directly so the barber can log in immediately without clicking a link.
 */
async function createAuthUser(
  db: DbClient,
  email: string,
  password: string,
  fullName: string,
): Promise<string> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("Supabase is not configured for user creation.");
  }

  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      data: { full_name: fullName },
    }),
  });

  const body = await res.json() as { user?: { id: string }; msg?: string; message?: string };

  if (!res.ok) {
    const msg = body.msg || body.message || "Signup failed";
    if (msg.toLowerCase().includes("already")) {
      const [existing] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, email.toLowerCase()))
        .limit(1);
      if (existing) return existing.id;
    }
    throw new Error(msg);
  }

  const userId = body.user?.id;
  if (!userId) throw new Error("No user ID returned from signup.");

  await db.execute(sql`
    UPDATE auth.users SET email_confirmed_at = NOW() WHERE id = ${userId}
  `);

  return userId;
}

export async function createStaff(
  db: DbClient,
  shopId: string,
  input: StaffInput,
): Promise<StaffWithServices> {
  let memberId: string | null = null;

  if (input.email && input.password) {
    const existingProfile = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, input.email.toLowerCase()))
      .limit(1);

    let userId: string;
    if (existingProfile.length > 0) {
      userId = existingProfile[0].id;
    } else {
      userId = await createAuthUser(db, input.email, input.password, input.displayName);
      await db.insert(profiles).values({
        id: userId,
        email: input.email.toLowerCase(),
        fullName: input.displayName,
      });
    }

    const [member] = await db
      .insert(shopMembers)
      .values({
        shopId,
        userId,
        role: "staff",
      })
      .returning();
    if (member) memberId = member.id;
  }

  const [row] = await db
    .insert(staff)
    .values({
      shopId,
      displayName: input.displayName,
      photoUrl: input.photoUrl ?? null,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
      memberId,
    })
    .returning();
  if (!row) throw new Error("Failed to create barber");
  const serviceIds = input.serviceIds ?? [];
  await setStaffServices(db, shopId, row.id, serviceIds);
  return { ...row, serviceIds };
}

export async function updateStaff(
  db: DbClient,
  shopId: string,
  staffId: string,
  input: StaffUpdateInput,
): Promise<StaffWithServices> {
  const values: Partial<typeof staff.$inferInsert> = {};
  if (input.displayName !== undefined) values.displayName = input.displayName;
  if (input.photoUrl !== undefined) values.photoUrl = input.photoUrl;
  if (input.isActive !== undefined) values.isActive = input.isActive;
  if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

  const [row] = await db
    .update(staff)
    .set(values)
    .where(and(eq(staff.shopId, shopId), eq(staff.id, staffId)))
    .returning();
  if (!row) throw notFound("Barber not found.");

  if (input.serviceIds !== undefined) {
    await setStaffServices(db, shopId, staffId, input.serviceIds);
  }

  const links = await db
    .select({ serviceId: staffServices.serviceId })
    .from(staffServices)
    .where(
      and(
        eq(staffServices.shopId, shopId),
        eq(staffServices.staffId, staffId),
      ),
    );
  return { ...row, serviceIds: links.map((link) => link.serviceId) };
}
