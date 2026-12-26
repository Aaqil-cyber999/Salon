import { z } from "zod";
import {
  MAX_BOOKING_NOTE_LENGTH,
  RESERVED_SLUGS,
  SLOT_INTERVAL_OPTIONS,
  SLUG_PATTERN,
} from "./constants";
import { normalizeSriLankanPhone } from "./phone";
import {
  bookingModes,
  bookingSources,
  bookingStatuses,
  feePolicies,
  memberRoles,
  shopStatuses,
} from "./status";
import { isValidLocalDate } from "./time";

export const phoneSchema = z
  .string()
  .trim()
  .min(9, "Enter a phone number.")
  .max(20, "That phone number is too long.")
  .refine((value) => normalizeSriLankanPhone(value) !== null, {
    message: "Enter a valid Sri Lankan mobile number, for example 077 123 4567.",
  });

const uuidSchema = z.string().uuid();
const localDateSchema = z
  .string()
  .refine(isValidLocalDate, "Use a valid date (YYYY-MM-DD).");
const instantSchema = z
  .string()
  .datetime({ offset: true, message: "Use an ISO-8601 instant." });

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "At least 3 characters.")
  .max(40, "At most 40 characters.")
  .regex(
    SLUG_PATTERN,
    "Use lowercase letters, numbers and hyphens; start and end with a letter or number.",
  )
  .refine((value) => !RESERVED_SLUGS.has(value), "That link is reserved.");

export const shopSlugParamSchema = z.object({ slug: slugSchema });
export const shopIdParamSchema = z.object({ shopId: uuidSchema });
export const bookingIdParamSchema = z.object({ id: uuidSchema });
export const tokenParamSchema = z.object({ token: z.string().min(20).max(200) });

/* ------------------------------------------------------------------ */
/* Customer flow                                                      */
/* ------------------------------------------------------------------ */

export const availabilityQuerySchema = z
  .object({
    serviceId: uuidSchema,
    date: localDateSchema,
    staffId: uuidSchema.optional(),
  })
  .strict();

export const availabilityDaysQuerySchema = z
  .object({
    serviceId: uuidSchema,
    month: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM."),
    staffId: uuidSchema.optional(),
  })
  .strict();

export const createBookingSchema = z
  .object({
    serviceId: uuidSchema,
    staffId: uuidSchema.nullable().optional(),
    startsAt: instantSchema,
    customerName: z.string().trim().min(2, "Enter your name.").max(80),
    customerPhone: phoneSchema,
    customerEmail: z
      .union([
        z
          .string()
          .trim()
          .max(254, "That email is too long.")
          .email("Enter a valid email address."),
        z.literal(""),
      ])
      .optional()
      .transform((value) => (value ? value : undefined)),
    customerNote: z
      .string()
      .trim()
      .max(MAX_BOOKING_NOTE_LENGTH, `Keep the note under ${MAX_BOOKING_NOTE_LENGTH} characters.`)
      .optional(),
    turnstileToken: z.string().max(4096).optional(),
    phoneVerifiedToken: z.string().max(1024).optional(),
  })
  .strict();

export const rescheduleBookingSchema = z
  .object({
    startsAt: instantSchema,
    staffId: uuidSchema.nullable().optional(),
  })
  .strict();

export const cancelBookingSchema = z
  .object({
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const lookupBookingSchema = z
  .object({
    slug: slugSchema,
    reference: z
      .string()
      .trim()
      .toUpperCase()
      .min(4)
      .max(20),
    phone: phoneSchema,
    turnstileToken: z.string().max(4096).optional(),
  })
  .strict();

export const lookupBookingsByPhoneSchema = z
  .object({
    phone: phoneSchema,
    turnstileToken: z.string().max(4096).optional(),
    phoneVerifiedToken: z.string().max(1024).optional(),
  })
  .strict();

export const lookupBookingByPhoneSchema = z
  .object({
    phone: phoneSchema,
    reference: z
      .string()
      .trim()
      .toUpperCase()
      .min(4)
      .max(20),
    turnstileToken: z.string().max(4096).optional(),
    phoneVerifiedToken: z.string().max(1024).optional(),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Dashboard                                                          */
/* ------------------------------------------------------------------ */

export const shopProfileUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(600).nullable().optional(),
    logoUrl: z.string().url().max(500).nullable().optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour such as #0E7A5F.")
      .nullable()
      .optional(),
    addressLine: z.string().trim().max(200).nullable().optional(),
    city: z.string().trim().max(80).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    whatsappNumber: z.string().trim().max(30).nullable().optional(),
    timezone: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const shopSettingsUpdateSchema = z
  .object({
    bookingMode: z.enum(bookingModes).optional(),
    slotIntervalMinutes: z
      .number()
      .int()
      .refine(
        (value) => (SLOT_INTERVAL_OPTIONS as readonly number[]).includes(value),
        "Choose a supported slot interval.",
      )
      .optional(),
    minNoticeMinutes: z.number().int().min(0).max(1440).optional(),
    maxAdvanceDays: z.number().int().min(1).max(365).optional(),
    bufferMinutes: z.number().int().min(0).max(240).optional(),
    appointmentFeeCents: z.number().int().min(0).max(10_000_000).optional(),
    feePolicy: z.enum(feePolicies).optional(),
    feePolicyText: z.string().trim().max(600).nullable().optional(),
    allowCustomerCancel: z.boolean().optional(),
    cancelCutoffMinutes: z.number().int().min(0).max(20_160).optional(),
    allowCustomerReschedule: z.boolean().optional(),
    rescheduleCutoffMinutes: z.number().int().min(0).max(20_160).optional(),
    maxActiveBookingsPerPhone: z.number().int().min(1).max(10).optional(),
    allowWalkIns: z.boolean().optional(),
  })
  .strict();

export const serviceInputSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(400).nullable().optional(),
    durationMinutes: z.number().int().min(5).max(480),
    priceCents: z.number().int().min(0).max(10_000_000),
    appointmentFeeCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const serviceUpdateSchema = serviceInputSchema.partial();

export const staffInputSchema = z
  .object({
    displayName: z.string().trim().min(2).max(60),
    photoUrl: z.string().url().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    serviceIds: z.array(uuidSchema).max(100).optional(),
    email: z.string().email().max(255).optional(),
    password: z.string().min(6).max(100).optional(),
  })
  .strict();

export const staffUpdateSchema = staffInputSchema.partial();

export const workingHourWindowSchema = z
  .object({
    weekday: z.number().int().min(1).max(7),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .strict()
  .refine((value) => value.startMinute < value.endMinute, {
    message: "The start time must be before the end time.",
    path: ["endMinute"],
  });

export const workingHoursReplaceSchema = z
  .object({
    staffId: uuidSchema.nullable().optional(),
    windows: z.array(workingHourWindowSchema).max(100),
  })
  .strict();

export const closureInputSchema = z
  .object({
    staffId: uuidSchema.nullable().optional(),
    startsOn: localDateSchema,
    endsOn: localDateSchema,
    reason: z.string().trim().max(200).nullable().optional(),
  })
  .strict()
  .refine((value) => value.endsOn >= value.startsOn, {
    message: "The end date cannot be before the start date.",
    path: ["endsOn"],
  });

export const timeBlockInputSchema = z
  .object({
    staffId: uuidSchema,
    startsAt: instantSchema,
    endsAt: instantSchema,
    reason: z.string().trim().max(200).nullable().optional(),
  })
  .strict()
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: "The end time must be after the start time.",
    path: ["endsAt"],
  });

export const walkInBookingSchema = z
  .object({
    serviceId: uuidSchema,
    staffId: uuidSchema,
    startsAt: instantSchema.optional(),
    now: z.boolean().optional(),
    customerName: z.string().trim().min(1).max(80),
    customerPhone: phoneSchema.optional(),
    customerNote: z.string().trim().max(MAX_BOOKING_NOTE_LENGTH).optional(),
    allowOutsideHours: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.now === true || Boolean(value.startsAt), {
    message: "Choose a start time or start now.",
    path: ["startsAt"],
  });

export const paymentMethods = ["cash", "card", "transfer"] as const;

export const bookingStatusUpdateSchema = z
  .object({
    to: z.enum(bookingStatuses),
    reason: z.string().trim().max(200).optional(),
    /** Completion only: what was collected, in cents. */
    chargeCents: z.number().int().min(0).max(100_000_000).optional(),
    tipCents: z.number().int().min(0).max(10_000_000).optional(),
    paymentMethod: z.enum(paymentMethods).optional(),
  })
  .strict();

export const accountsQuerySchema = z
  .object({
    from: localDateSchema,
    to: localDateSchema,
  })
  .strict()
  .refine((value) => value.to >= value.from, {
    message: "The end date cannot be before the start date.",
    path: ["to"],
  });

export const bookingRescheduleSchema = z
  .object({
    startsAt: instantSchema,
    staffId: uuidSchema.optional(),
    allowOutsideHours: z.boolean().optional(),
  })
  .strict();

export const bookingsQuerySchema = z
  .object({
    from: localDateSchema.optional(),
    to: localDateSchema.optional(),
    status: z.enum(bookingStatuses).optional(),
    staffId: uuidSchema.optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    direction: z.enum(["asc", "desc"]).optional(),
  })
  .strict();

export const statsQuerySchema = z
  .object({
    range: z.enum(["today", "week", "month"]).default("today"),
  })
  .strict();

export const customersQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

/* ------------------------------------------------------------------ */
/* Admin                                                              */
/* ------------------------------------------------------------------ */

export const adminShopCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    slug: slugSchema,
    ownerEmail: z.string().trim().toLowerCase().email(),
    timezone: z.string().trim().min(1).max(60).optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    city: z.string().trim().max(80).nullable().optional(),
    addressLine: z.string().trim().max(200).nullable().optional(),
    appointmentFeeCents: z.number().int().min(0).max(10_000_000).optional(),
  })
  .strict();

export const adminShopStatusSchema = z
  .object({
    status: z.enum(shopStatuses),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const adminShopPhotoSchema = z
  .object({
    logoUrl: z.string().trim().url().max(1000).nullable(),
  })
  .strict();

export const adminShopsQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
    status: z.enum(shopStatuses).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const adminBookingsQuerySchema = z
  .object({
    shopId: uuidSchema.optional(),
    from: instantSchema.optional(),
    to: instantSchema.optional(),
    status: z.enum(bookingStatuses).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export const selfSignupShopSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    slug: slugSchema,
    timezone: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const memberRoleSchema = z.enum(memberRoles);
export const bookingSourceSchema = z.enum(bookingSources);

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;
export type LookupBookingInput = z.infer<typeof lookupBookingSchema>;
export type LookupBookingsByPhoneInput = z.infer<
  typeof lookupBookingsByPhoneSchema
>;
export type LookupBookingByPhoneInput = z.infer<
  typeof lookupBookingByPhoneSchema
>;
export type ShopProfileUpdateInput = z.infer<typeof shopProfileUpdateSchema>;
export type ShopSettingsUpdateInput = z.infer<typeof shopSettingsUpdateSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;
export type StaffInput = z.infer<typeof staffInputSchema>;
export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;
export type WorkingHoursReplaceInput = z.infer<
  typeof workingHoursReplaceSchema
>;
export type ClosureInput = z.infer<typeof closureInputSchema>;
export type TimeBlockInput = z.infer<typeof timeBlockInputSchema>;
export type WalkInBookingInput = z.infer<typeof walkInBookingSchema>;
export type BookingStatusUpdateInput = z.infer<
  typeof bookingStatusUpdateSchema
>;
export type BookingRescheduleInput = z.infer<typeof bookingRescheduleSchema>;
export type AccountsQueryInput = z.infer<typeof accountsQuerySchema>;
export type AdminShopCreateInput = z.infer<typeof adminShopCreateSchema>;
export type AdminShopStatusInput = z.infer<typeof adminShopStatusSchema>;
export type AdminShopPhotoInput = z.infer<typeof adminShopPhotoSchema>;
export type AdminBookingsQueryInput = z.infer<typeof adminBookingsQuerySchema>;
