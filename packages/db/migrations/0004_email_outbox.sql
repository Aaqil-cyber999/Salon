-- ---------------------------------------------------------------------------
-- Transactional email outbox
--
-- Bookings gain an optional customer email. A trigger enqueues one outbox
-- row per recipient inside the same transaction as the booking write, so an
-- email can never be sent for a booking that rolled back, and a failed send
-- can never undo a booking. Delivery happens asynchronously (Supabase
-- Database Webhook / scheduled drain -> Edge Function -> Resend).
--
-- The outbox is deny-by-default: RLS on, no policies, no grants for anon or
-- authenticated. Only the service role (Edge Function) can read or update it.
-- ---------------------------------------------------------------------------

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "customer_email" text;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE,
  booking_id uuid,
  kind text NOT NULL CHECK (
    kind IN (
      'welcome',
      'booking_created',
      'booking_confirmed',
      'booking_cancelled',
      'booking_rescheduled'
    )
  ),
  recipient_kind text NOT NULL CHECK (
    recipient_kind IN ('customer', 'barber', 'shop_user')
  ),
  recipient_email text NOT NULL,
  dedupe_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'sending', 'sent', 'failed')
  ),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  scheduled_at timestamp with time zone NOT NULL DEFAULT now(),
  sent_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT email_outbox_dedupe_key_unique UNIQUE (dedupe_key),
  CONSTRAINT email_outbox_email_check CHECK (position('@' in recipient_email) > 1)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS email_outbox_due_idx
  ON public.email_outbox (scheduled_at)
  WHERE status = 'pending';
--> statement-breakpoint

ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.email_outbox FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.email_outbox FROM authenticated';
  END IF;
END
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.queue_booking_emails()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_shop public.shops;
  v_staff_name text;
  v_barber_email text;
  v_base jsonb;
BEGIN
  SELECT * INTO v_shop FROM public.shops WHERE id = NEW.shop_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT st.display_name, p.email
    INTO v_staff_name, v_barber_email
  FROM public.staff st
  JOIN public.shop_members m
    ON m.shop_id = st.shop_id
   AND m.id = st.member_id
   AND m.is_active
  JOIN public.profiles p ON p.id = m.user_id
  WHERE st.shop_id = NEW.shop_id
    AND st.id = NEW.staff_id;

  v_base := jsonb_build_object(
    'reference', NEW.reference,
    'shopName', v_shop.name,
    'shopPhone', v_shop.phone,
    'shopCity', v_shop.city,
    'timezone', v_shop.timezone,
    'serviceName', NEW.service_name,
    'staffName', v_staff_name,
    'startsAt', NEW.starts_at,
    'status', NEW.status,
    'customerName', NEW.customer_name,
    'customerPhone', NEW.customer_phone_e164
  );

  IF TG_OP = 'INSERT' THEN
    /* Walk-ins and staff-created bookings never email the customer; the
     * barber of an online booking still gets the heads-up. */
    IF NEW.source = 'online' THEN
      IF NEW.customer_email IS NOT NULL THEN
        INSERT INTO public.email_outbox
          (shop_id, booking_id, kind, recipient_kind, recipient_email,
           dedupe_key, payload)
        VALUES (
          NEW.shop_id, NEW.id, 'booking_created', 'customer',
          lower(NEW.customer_email),
          'booking_created:' || NEW.id::text || ':' || lower(NEW.customer_email),
          v_base || jsonb_build_object('event', 'booking_created', 'audience', 'customer')
        )
        ON CONFLICT (dedupe_key) DO NOTHING;
      END IF;

      IF v_barber_email IS NOT NULL THEN
        INSERT INTO public.email_outbox
          (shop_id, booking_id, kind, recipient_kind, recipient_email,
           dedupe_key, payload)
        VALUES (
          NEW.shop_id, NEW.id, 'booking_created', 'barber',
          lower(v_barber_email),
          'booking_created_barber:' || NEW.id::text || ':' || lower(v_barber_email),
          v_base || jsonb_build_object('event', 'booking_created', 'audience', 'barber')
        )
        ON CONFLICT (dedupe_key) DO NOTHING;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  /* Cancellation (by the customer or the shop). The barber only hears about
   * customer-initiated cancellations; they performed shop-side ones. */
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('cancelled', 'rejected') THEN
    IF NEW.customer_email IS NOT NULL THEN
      INSERT INTO public.email_outbox
        (shop_id, booking_id, kind, recipient_kind, recipient_email,
         dedupe_key, payload)
      VALUES (
        NEW.shop_id, NEW.id, 'booking_cancelled', 'customer',
        lower(NEW.customer_email),
        'booking_cancelled:' || NEW.id::text || ':' || lower(NEW.customer_email),
        v_base || jsonb_build_object('event', 'booking_cancelled', 'audience', 'customer')
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;

    IF v_barber_email IS NOT NULL AND NEW.cancelled_by = 'customer' THEN
      INSERT INTO public.email_outbox
        (shop_id, booking_id, kind, recipient_kind, recipient_email,
         dedupe_key, payload)
      VALUES (
        NEW.shop_id, NEW.id, 'booking_cancelled', 'barber',
        lower(v_barber_email),
        'booking_cancelled_barber:' || NEW.id::text || ':' || lower(v_barber_email),
        v_base || jsonb_build_object('event', 'booking_cancelled', 'audience', 'barber')
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;

  /* Approval flow: the shop confirmed a pending request. */
  IF OLD.status = 'pending' AND NEW.status = 'confirmed' THEN
    IF NEW.customer_email IS NOT NULL THEN
      INSERT INTO public.email_outbox
        (shop_id, booking_id, kind, recipient_kind, recipient_email,
         dedupe_key, payload)
      VALUES (
        NEW.shop_id, NEW.id, 'booking_confirmed', 'customer',
        lower(NEW.customer_email),
        'booking_confirmed:' || NEW.id::text || ':' || lower(NEW.customer_email),
        v_base || jsonb_build_object('event', 'booking_confirmed', 'audience', 'customer')
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;

  /* Time or barber changed on a live booking. The timestamp in the key lets
   * a customer reschedule more than once without duplicate suppression. */
  IF (NEW.starts_at IS DISTINCT FROM OLD.starts_at
      OR NEW.staff_id IS DISTINCT FROM OLD.staff_id)
     AND NEW.status IN ('pending', 'confirmed')
     AND NEW.source = 'online' THEN
    IF NEW.customer_email IS NOT NULL THEN
      INSERT INTO public.email_outbox
        (shop_id, booking_id, kind, recipient_kind, recipient_email,
         dedupe_key, payload)
      VALUES (
        NEW.shop_id, NEW.id, 'booking_rescheduled', 'customer',
        lower(NEW.customer_email),
        'booking_rescheduled:' || NEW.id::text || ':' || lower(NEW.customer_email)
          || ':' || to_char(NEW.starts_at, 'YYYYMMDDHH24MISS')
          || ':' || NEW.staff_id::text,
        v_base || jsonb_build_object('event', 'booking_rescheduled', 'audience', 'customer')
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;

    IF v_barber_email IS NOT NULL THEN
      INSERT INTO public.email_outbox
        (shop_id, booking_id, kind, recipient_kind, recipient_email,
         dedupe_key, payload)
      VALUES (
        NEW.shop_id, NEW.id, 'booking_rescheduled', 'barber',
        lower(v_barber_email),
        'booking_rescheduled_barber:' || NEW.id::text || ':' || lower(v_barber_email)
          || ':' || to_char(NEW.starts_at, 'YYYYMMDDHH24MISS')
          || ':' || NEW.staff_id::text,
        v_base || jsonb_build_object('event', 'booking_rescheduled', 'audience', 'barber')
      )
      ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;
--> statement-breakpoint

DROP TRIGGER IF EXISTS bookings_queue_emails ON public.bookings;
--> statement-breakpoint

CREATE TRIGGER bookings_queue_emails
  AFTER INSERT OR UPDATE OF status, starts_at, staff_id, cancelled_by
  ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.queue_booking_emails();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.queue_welcome_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NEW.email IS NULL OR btrim(NEW.email) = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.email_outbox
    (shop_id, booking_id, kind, recipient_kind, recipient_email,
     dedupe_key, payload)
  VALUES (
    NULL, NULL, 'welcome', 'shop_user', lower(NEW.email),
    'welcome:' || NEW.id::text,
    jsonb_build_object(
      'event', 'welcome',
      'audience', 'shop_user',
      'fullName', NEW.full_name
    )
  )
  ON CONFLICT (dedupe_key) DO NOTHING;

  RETURN NEW;
END;
$fn$;
--> statement-breakpoint

DROP TRIGGER IF EXISTS profiles_queue_welcome_email ON public.profiles;
--> statement-breakpoint

CREATE TRIGGER profiles_queue_welcome_email
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.queue_welcome_email();
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.queue_booking_emails() FROM PUBLIC;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.queue_welcome_email() FROM PUBLIC;
