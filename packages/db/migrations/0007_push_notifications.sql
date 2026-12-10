-- ---------------------------------------------------------------------------
-- Appointment push reminders
--
-- A browser push subscription belongs to one booking. The matching manage
-- token is never stored: the booking-push Edge Function hashes the token the
-- client presents and looks the booking up by manage_token_hash.
--
-- Delivery is asynchronous through the same 5-minute pg_cron drain pattern as
-- the email outbox. Two reminder windows are supported:
--   day_before  : ~24 hours before the appointment ("Tomorrow at 10:00 AM")
--   hour_before : ~1 hour before the appointment  ("In 1 hour at 10:00 AM")
-- push_deliveries records one row per subscription and kind so a late or
-- duplicated cron tick cannot send the same reminder twice.
--
-- Deny-by-default: RLS on, no policies, anon/authenticated revoked. Only the
--service role (Edge Function) reads or writes these tables.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_booking_endpoint_unique UNIQUE (booking_id, endpoint)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS push_subscriptions_booking_idx
  ON public.push_subscriptions (booking_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.push_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.push_subscriptions(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('day_before', 'hour_before')),
  sent_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT push_deliveries_subscription_kind_unique UNIQUE (subscription_id, kind)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS bookings_reminder_window_idx
  ON public.bookings (starts_at)
  WHERE status IN ('pending', 'confirmed');
--> statement-breakpoint

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.push_subscriptions FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE public.push_deliveries FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.push_subscriptions FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.push_deliveries FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscriptions TO service_role';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_deliveries TO service_role';
  END IF;
END
$$;
--> statement-breakpoint

-- Schedule the drain without committing the dispatch secret to the repository:
-- copy the secret and function base URL from the existing email drain job.
DO $$
DECLARE
  v_secret text;
  v_base text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    RAISE NOTICE 'booking-push cron not scheduled: pg_cron is not installed';
    RETURN;
  END IF;

  SELECT
    (regexp_match(command, '''x-dispatch-secret'',\s*''([^'']+)'''))[1],
    (regexp_match(command, '(https://[^'']+/functions/v1/)'))[1]
    INTO v_secret, v_base
  FROM cron.job
  WHERE jobname = 'email-outbox-drain';

  IF v_secret IS NULL OR v_base IS NULL THEN
    RAISE NOTICE 'booking-push cron not scheduled: email-outbox-drain secret/url not found';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('booking-push-reminders');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  PERFORM cron.schedule(
    'booking-push-reminders',
    '*/5 * * * *',
    format(
      'select net.http_post(url := %L, headers := jsonb_build_object(''content-type'',''application/json'',''x-dispatch-secret'',%L), body := ''{"drain":true}''::jsonb);',
      v_base || 'booking-push',
      v_secret
    )
  );
END
$$;
