-- Custom reminder times
--
-- Customers choose when they get their push reminder (15 min, 30 min, 1 hr,
-- 2 hr, 3 hr before the appointment). The old fixed day_before / hour_before
-- kinds are kept for backwards compatibility but the drain now uses the
-- per-subscription reminder_minutes column.

ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS reminder_minutes int NOT NULL DEFAULT 60;

--> statement-breakpoint

ALTER TABLE public.push_deliveries
  DROP CONSTRAINT IF EXISTS push_deliveries_kind_check;

ALTER TABLE public.push_deliveries
  ADD CONSTRAINT push_deliveries_kind_check
  CHECK (kind IN ('day_before', 'hour_before', 'custom'));
