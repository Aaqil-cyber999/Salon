import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums                                                              */
/* ------------------------------------------------------------------ */

export const shopStatusEnum = pgEnum("shop_status", [
  "active",
  "suspended",
  "pending",
]);
export const memberRoleEnum = pgEnum("member_role", ["owner", "staff"]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "pending",
  "confirmed",
  "arrived",
  "in_progress",
  "completed",
  "cancelled",
  "rejected",
  "no_show",
]);
export const bookingSourceEnum = pgEnum("booking_source", [
  "online",
  "walk_in",
  "manual",
]);
export const bookingModeEnum = pgEnum("booking_mode", ["auto", "approval"]);
export const feePolicyEnum = pgEnum("fee_policy", [
  "unspecified",
  "refundable",
  "non_refundable",
  "custom",
]);
export const changedByKindEnum = pgEnum("changed_by_kind", [
  "customer",
  "shop_user",
  "system",
]);

/* ------------------------------------------------------------------ */
/* Accounts                                                           */
/* ------------------------------------------------------------------ */

/**
 * App-level user record. `id` equals the Supabase auth user id; there is
 * deliberately no FK into the auth schema, which the app does not own.
 */
export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull(),
  fullName: text("full_name"),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const platformAdmins = pgTable("platform_admins", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/* ------------------------------------------------------------------ */
/* Tenants                                                            */
/* ------------------------------------------------------------------ */

export const shops = pgTable(
  "shops",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    status: shopStatusEnum("status").default("active").notNull(),
    description: text("description"),
    logoUrl: text("logo_url"),
    accentColor: text("accent_color"),
    addressLine: text("address_line"),
    city: text("city"),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    phone: text("phone"),
    whatsappNumber: text("whatsapp_number"),
    timezone: text("timezone").default("Asia/Colombo").notNull(),
    currency: text("currency").default("LKR").notNull(),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    suspendedReason: text("suspended_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shops_slug_unique").on(table.slug),
    index("shops_status_idx").on(table.status),
  ],
);

export const shopSettings = pgTable(
  "shop_settings",
  {
    shopId: uuid("shop_id")
      .primaryKey()
      .references(() => shops.id, { onDelete: "cascade" }),
    bookingMode: bookingModeEnum("booking_mode").default("auto").notNull(),
    slotIntervalMinutes: integer("slot_interval_minutes").default(15).notNull(),
    minNoticeMinutes: integer("min_notice_minutes").default(60).notNull(),
    maxAdvanceDays: integer("max_advance_days").default(30).notNull(),
    bufferMinutes: integer("buffer_minutes").default(0).notNull(),
    appointmentFeeCents: integer("appointment_fee_cents").default(0).notNull(),
    feePolicy: feePolicyEnum("fee_policy").default("unspecified").notNull(),
    feePolicyText: text("fee_policy_text"),
    allowCustomerCancel: boolean("allow_customer_cancel").default(true).notNull(),
    cancelCutoffMinutes: integer("cancel_cutoff_minutes")
      .default(120)
      .notNull(),
    allowCustomerReschedule: boolean("allow_customer_reschedule")
      .default(true)
      .notNull(),
    rescheduleCutoffMinutes: integer("reschedule_cutoff_minutes")
      .default(120)
      .notNull(),
    maxActiveBookingsPerPhone: integer("max_active_bookings_per_phone")
      .default(2)
      .notNull(),
    allowWalkIns: boolean("allow_walk_ins").default(true).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "shop_settings_slot_interval_check",
      sql`${table.slotIntervalMinutes} in (5, 10, 15, 20, 30, 45, 60)`,
    ),
    check(
      "shop_settings_min_notice_check",
      sql`${table.minNoticeMinutes} between 0 and 1440`,
    ),
    check(
      "shop_settings_max_advance_check",
      sql`${table.maxAdvanceDays} between 1 and 365`,
    ),
    check(
      "shop_settings_appointment_fee_check",
      sql`${table.appointmentFeeCents} >= 0`,
    ),
  ],
);

/** Source of truth for who may access which shop and in what role. */
export const shopMembers = pgTable(
  "shop_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("staff"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_members_shop_user_unique").on(table.shopId, table.userId),
    unique("shop_members_shop_id_id_unique").on(table.shopId, table.id),
    index("shop_members_user_idx").on(table.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* Catalogue and schedule                                             */
/* ------------------------------------------------------------------ */

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => shopMembers.id, {
      onDelete: "set null",
    }),
    displayName: text("display_name").notNull(),
    photoUrl: text("photo_url"),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("staff_shop_id_id_unique").on(table.shopId, table.id),
    index("staff_shop_active_idx").on(table.shopId, table.isActive),
    index("staff_shop_sort_idx").on(table.shopId, table.sortOrder),
  ],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    durationMinutes: integer("duration_minutes").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** Null means: use the shop's default appointment fee. */
    appointmentFeeCents: integer("appointment_fee_cents"),
    isActive: boolean("is_active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("services_shop_id_id_unique").on(table.shopId, table.id),
    index("services_shop_active_idx").on(table.shopId, table.isActive),
    check(
      "services_duration_check",
      sql`${table.durationMinutes} between 5 and 480`,
    ),
    check("services_price_check", sql`${table.priceCents} >= 0`),
    check(
      "services_fee_check",
      sql`${table.appointmentFeeCents} is null or ${table.appointmentFeeCents} >= 0`,
    ),
  ],
);

export const staffServices = pgTable(
  "staff_services",
  {
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").notNull(),
    serviceId: uuid("service_id").notNull(),
  },
  (table) => [
    primaryKey({ name: "staff_services_pk", columns: [table.staffId, table.serviceId] }),
    foreignKey({
      name: "staff_services_staff_fk",
      columns: [table.shopId, table.staffId],
      foreignColumns: [staff.shopId, staff.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "staff_services_service_fk",
      columns: [table.shopId, table.serviceId],
      foreignColumns: [services.shopId, services.id],
    }).onDelete("cascade"),
    index("staff_services_shop_idx").on(table.shopId),
    index("staff_services_service_idx").on(table.serviceId),
  ],
);

export const workingHours = pgTable(
  "working_hours",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    /** Null = shop opening hours. Set = that barber's own weekly schedule. */
    staffId: uuid("staff_id"),
    weekday: smallint("weekday").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
  },
  (table) => [
    index("working_hours_shop_staff_weekday_idx").on(
      table.shopId,
      table.staffId,
      table.weekday,
    ),
    foreignKey({
      name: "working_hours_staff_fk",
      columns: [table.shopId, table.staffId],
      foreignColumns: [staff.shopId, staff.id],
    }).onDelete("cascade"),
    check("working_hours_weekday_check", sql`${table.weekday} between 1 and 7`),
    check(
      "working_hours_minutes_check",
      sql`${table.startMinute} >= 0 and ${table.startMinute} < ${table.endMinute} and ${table.endMinute} <= 1440`,
    ),
  ],
);

export const shopClosures = pgTable(
  "shop_closures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    /** Null = whole shop closed. Set = that barber is away. */
    staffId: uuid("staff_id"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("shop_closures_shop_dates_idx").on(
      table.shopId,
      table.startsOn,
      table.endsOn,
    ),
    foreignKey({
      name: "shop_closures_staff_fk",
      columns: [table.shopId, table.staffId],
      foreignColumns: [staff.shopId, staff.id],
    }).onDelete("cascade"),
    check(
      "shop_closures_dates_check",
      sql`${table.endsOn} >= ${table.startsOn}`,
    ),
  ],
);

export const timeBlocks = pgTable(
  "time_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("time_blocks_shop_staff_start_idx").on(
      table.shopId,
      table.staffId,
      table.startsAt,
    ),
    foreignKey({
      name: "time_blocks_staff_fk",
      columns: [table.shopId, table.staffId],
      foreignColumns: [staff.shopId, staff.id],
    }).onDelete("cascade"),
    check("time_blocks_range_check", sql`${table.endsAt} > ${table.startsAt}`),
  ],
);

/* ------------------------------------------------------------------ */
/* Customers and bookings                                             */
/* ------------------------------------------------------------------ */

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    fullName: text("full_name"),
    phoneE164: text("phone_e164").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastBookingAt: timestamp("last_booking_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("customers_shop_phone_unique").on(
      table.shopId,
      table.phoneE164,
    ),
    unique("customers_shop_id_id_unique").on(table.shopId, table.id),
    index("customers_shop_last_booking_idx").on(
      table.shopId,
      table.lastBookingAt,
    ),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    /** Queue ticket shown to staff: W-001 for walk-ins, A-001 for appointments. */
    queueToken: text("queue_token"),
    staffId: uuid("staff_id").notNull(),
    serviceId: uuid("service_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    /** Snapshots: editing a service later must never rewrite history. */
    customerName: text("customer_name").notNull(),
    customerPhoneE164: text("customer_phone_e164").notNull(),
    /** Optional; only online bookings that collect it receive email copies. */
    customerEmail: text("customer_email"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** ends_at + shop buffer; what the exclusion constraint protects. */
    occupiesUntil: timestamp("occupies_until", { withTimezone: true }).notNull(),
    status: bookingStatusEnum("status").notNull().default("confirmed"),
    source: bookingSourceEnum("source").notNull().default("online"),
    serviceName: text("service_name").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    servicePriceCents: integer("service_price_cents").notNull(),
    appointmentFeeCents: integer("appointment_fee_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    /** What was actually collected on completion (may differ from the quote). */
    chargeCents: integer("charge_cents"),
    tipCents: integer("tip_cents").notNull().default(0),
    paymentMethod: text("payment_method"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    customerNote: text("customer_note"),
    internalNote: text("internal_note"),
    manageTokenHash: text("manage_token_hash"),
    idempotencyKey: text("idempotency_key"),
    cancelledBy: text("cancelled_by"),
    cancelReason: text("cancel_reason"),
    createdByUserId: uuid("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("bookings_shop_reference_unique").on(
      table.shopId,
      table.reference,
    ),
    unique("bookings_shop_id_id_unique").on(table.shopId, table.id),
    uniqueIndex("bookings_manage_token_hash_unique").on(table.manageTokenHash),
    uniqueIndex("bookings_shop_idempotency_unique")
      .on(table.shopId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} is not null`),
    index("bookings_shop_starts_idx").on(table.shopId, table.startsAt),
    index("bookings_shop_staff_starts_idx").on(
      table.shopId,
      table.staffId,
      table.startsAt,
    ),
    index("bookings_shop_status_starts_idx").on(
      table.shopId,
      table.status,
      table.startsAt,
    ),
    index("bookings_shop_customer_idx").on(table.shopId, table.customerId),
    foreignKey({
      name: "bookings_staff_fk",
      columns: [table.shopId, table.staffId],
      foreignColumns: [staff.shopId, staff.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_service_fk",
      columns: [table.shopId, table.serviceId],
      foreignColumns: [services.shopId, services.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "bookings_customer_fk",
      columns: [table.shopId, table.customerId],
      foreignColumns: [customers.shopId, customers.id],
    }).onDelete("restrict"),
    check("bookings_time_check", sql`${table.endsAt} > ${table.startsAt}`),
    check(
      "bookings_occupies_check",
      sql`${table.occupiesUntil} >= ${table.endsAt}`,
    ),
    check("bookings_total_check", sql`${table.totalCents} >= 0`),
  ],
);

/* Queue written by triggers (0004_email_outbox.sql); drained by a Supabase
 * Edge Function. Never readable by the client: RLS on, no policies, no grants. */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id").references(() => shops.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id"),
    kind: text("kind").notNull(),
    recipientKind: text("recipient_kind").notNull(),
    recipientEmail: text("recipient_email").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    payload: jsonb("payload").notNull().default({}),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("email_outbox_dedupe_key_unique").on(table.dedupeKey),
    index("email_outbox_due_idx")
      .on(table.scheduledAt)
      .where(sql`${table.status} = 'pending'`),
  ],
);

export const bookingStatusHistory = pgTable(
  "booking_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    shopId: uuid("shop_id")
      .notNull()
      .references(() => shops.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id").notNull(),
    fromStatus: bookingStatusEnum("from_status"),
    toStatus: bookingStatusEnum("to_status").notNull(),
    changedByKind: changedByKindEnum("changed_by_kind").notNull(),
    changedByUserId: uuid("changed_by_user_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("booking_status_history_booking_created_idx").on(
      table.bookingId,
      table.createdAt,
    ),
    foreignKey({
      name: "booking_status_history_booking_fk",
      columns: [table.shopId, table.bookingId],
      foreignColumns: [bookings.shopId, bookings.id],
    }).onDelete("cascade"),
  ],
);

export type Shop = typeof shops.$inferSelect;
export type ShopSettingsRow = typeof shopSettings.$inferSelect;
export type StaffRow = typeof staff.$inferSelect;
export type ServiceRow = typeof services.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type CustomerRow = typeof customers.$inferSelect;
export type ShopMemberRow = typeof shopMembers.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type WorkingHourRow = typeof workingHours.$inferSelect;
export type ShopClosureRow = typeof shopClosures.$inferSelect;
export type TimeBlockRow = typeof timeBlocks.$inferSelect;
