-- ---------------------------------------------------------------------------
-- Income records: what was actually collected when a booking was completed.
--
-- charge_cents may differ from total_cents (discounts, rounding, extras), and
-- tip_cents is tracked separately so reports can split service income from
-- gratuity. Historical completions are backfilled from the quoted total.
-- ---------------------------------------------------------------------------

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "charge_cents" integer;
--> statement-breakpoint

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "tip_cents" integer NOT NULL DEFAULT 0;
--> statement-breakpoint

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "payment_method" text;
--> statement-breakpoint

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone;
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_charge_nonnegative'
  ) THEN
    ALTER TABLE "bookings" ADD CONSTRAINT "bookings_charge_nonnegative"
      CHECK ("charge_cents" IS NULL OR "charge_cents" >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_tip_nonnegative'
  ) THEN
    ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tip_nonnegative"
      CHECK ("tip_cents" >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_payment_method_check'
  ) THEN
    ALTER TABLE "bookings" ADD CONSTRAINT "bookings_payment_method_check"
      CHECK ("payment_method" IS NULL OR "payment_method" IN ('cash', 'card', 'transfer'));
  END IF;
END
$$;
--> statement-breakpoint

UPDATE "bookings"
   SET "completed_at" = "updated_at"
 WHERE "status" = 'completed' AND "completed_at" IS NULL;
--> statement-breakpoint

UPDATE "bookings"
   SET "charge_cents" = "total_cents"
 WHERE "status" = 'completed' AND "charge_cents" IS NULL;
