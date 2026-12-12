import { and, asc, eq, gte, isNull, lte } from "drizzle-orm";
import {
  shopClosures,
  staff,
  timeBlocks,
  workingHours,
  type DbClient,
  type ShopClosureRow,
  type TimeBlockRow,
  type WorkingHourRow,
} from "@barberbook/db";
import type {
  ClosureInput,
  TimeBlockInput,
  WorkingHoursReplaceInput,
} from "@barberbook/shared/schemas";
import { notFound } from "../errors";

export async function listWorkingHours(
  db: DbClient,
  shopId: string,
  staffId: string | null,
): Promise<WorkingHourRow[]> {
  return db
    .select()
    .from(workingHours)
    .where(
      and(
        eq(workingHours.shopId, shopId),
        staffId === null
          ? isNull(workingHours.staffId)
          : eq(workingHours.staffId, staffId),
      ),
    )
    .orderBy(asc(workingHours.weekday), asc(workingHours.startMinute));
}

async function assertBarber(db: DbClient, shopId: string, staffId: string) {
  const [row] = await db
    .select({ id: staff.id })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.id, staffId)))
    .limit(1);
  if (!row) throw notFound("Barber not found.");
}

export async function replaceWorkingHours(
  db: DbClient,
  shopId: string,
  input: WorkingHoursReplaceInput,
): Promise<WorkingHourRow[]> {
  const staffId = input.staffId ?? null;
  if (staffId) await assertBarber(db, shopId, staffId);

  await db.transaction(async (tx) => {
    await tx
      .delete(workingHours)
      .where(
        and(
          eq(workingHours.shopId, shopId),
          staffId === null
            ? isNull(workingHours.staffId)
            : eq(workingHours.staffId, staffId),
        ),
      );
    if (input.windows.length > 0) {
      await tx.insert(workingHours).values(
        input.windows.map((window) => ({
          shopId,
          staffId,
          weekday: window.weekday,
          startMinute: window.startMinute,
          endMinute: window.endMinute,
        })),
      );
    }
  });

  return listWorkingHours(db, shopId, staffId);
}

export async function listClosures(
  db: DbClient,
  shopId: string,
): Promise<ShopClosureRow[]> {
  return db
    .select()
    .from(shopClosures)
    .where(eq(shopClosures.shopId, shopId))
    .orderBy(asc(shopClosures.startsOn));
}

export async function createClosure(
  db: DbClient,
  shopId: string,
  input: ClosureInput,
): Promise<ShopClosureRow> {
  const staffId = input.staffId ?? null;
  if (staffId) await assertBarber(db, shopId, staffId);
  const [row] = await db
    .insert(shopClosures)
    .values({
      shopId,
      staffId,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      reason: input.reason ?? null,
    })
    .returning();
  if (!row) throw new Error("Failed to create closure");
  return row;
}

export async function deleteClosure(
  db: DbClient,
  shopId: string,
  closureId: string,
): Promise<void> {
  const result = await db
    .delete(shopClosures)
    .where(
      and(eq(shopClosures.shopId, shopId), eq(shopClosures.id, closureId)),
    )
    .returning({ id: shopClosures.id });
  if (result.length === 0) throw notFound("Closure not found.");
}

export async function listTimeBlocks(
  db: DbClient,
  shopId: string,
  from: Date,
  to: Date,
  staffId?: string,
): Promise<TimeBlockRow[]> {
  return db
    .select()
    .from(timeBlocks)
    .where(
      and(
        eq(timeBlocks.shopId, shopId),
        gte(timeBlocks.endsAt, from),
        lte(timeBlocks.startsAt, to),
        staffId ? eq(timeBlocks.staffId, staffId) : undefined,
      ),
    )
    .orderBy(asc(timeBlocks.startsAt));
}

export async function createTimeBlock(
  db: DbClient,
  shopId: string,
  input: TimeBlockInput,
  createdBy: string,
): Promise<TimeBlockRow> {
  await assertBarber(db, shopId, input.staffId);
  const [row] = await db
    .insert(timeBlocks)
    .values({
      shopId,
      staffId: input.staffId,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      reason: input.reason ?? null,
      createdBy,
    })
    .returning();
  if (!row) throw new Error("Failed to create time block");
  return row;
}

export async function deleteTimeBlock(
  db: DbClient,
  shopId: string,
  blockId: string,
): Promise<void> {
  const result = await db
    .delete(timeBlocks)
    .where(and(eq(timeBlocks.shopId, shopId), eq(timeBlocks.id, blockId)))
    .returning({ id: timeBlocks.id });
  if (result.length === 0) throw notFound("Time block not found.");
}
