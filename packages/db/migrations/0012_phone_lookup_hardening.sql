-- ---------------------------------------------------------------------------
-- Phone lookup hardening
--
-- The original phone-only lookup minted a fresh manage token for every match,
-- so anyone who knew a customer's number could cancel or reschedule their
-- bookings. Phone-only lookup is now read-only: it returns a short summary
-- (shop, service, time, status) with no reference, no customer details and no
-- token. Opening a booking requires the reference from the confirmation
-- together with the phone number, which mints the token.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.lookup_bookings_by_phone(p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_phone text := btrim(coalesce(p_phone, ''));
  v_row record;
  v_items jsonb := '[]'::jsonb;
  v_attempts int;
BEGIN
  IF v_phone !~ '^\+947[0-9]{8}$' THEN
    RETURN jsonb_build_object('bookings', '[]'::jsonb);
  END IF;

  DELETE FROM public.phone_lookup_log
    WHERE created_at < now() - interval '1 day';

  SELECT count(*) INTO v_attempts
    FROM public.phone_lookup_log
   WHERE phone = v_phone
     AND created_at > now() - interval '10 minutes';

  IF v_attempts >= 8 THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'code', 'rate_limited',
        'message', 'Too many lookups. Please wait a few minutes and try again.'
      )
    );
  END IF;

  INSERT INTO public.phone_lookup_log (phone) VALUES (v_phone);

  FOR v_row IN
    SELECT s.slug, s.name, s.timezone, b.service_name, b.starts_at, b.status,
           st.display_name
      FROM public.bookings b
      JOIN public.shops s ON s.id = b.shop_id
      LEFT JOIN public.staff st
        ON st.shop_id = b.shop_id AND st.id = b.staff_id
     WHERE b.customer_phone_e164 = v_phone
       AND s.status = 'active'
       AND b.starts_at > now() - interval '30 days'
     ORDER BY b.starts_at DESC
     LIMIT 20
  LOOP
    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'shopSlug', v_row.slug,
        'shopName', v_row.name,
        'timezone', v_row.timezone,
        'serviceName', v_row.service_name,
        'staffName', v_row.display_name,
        'startsAt', to_char(v_row.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'status', v_row.status
      )
    );
  END LOOP;

  RETURN jsonb_build_object('bookings', v_items);
END;
$fn$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.lookup_booking_by_phone(
  p_phone text,
  p_reference text,
  p_new_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_phone text := btrim(coalesce(p_phone, ''));
  v_reference text := upper(regexp_replace(coalesce(p_reference, ''), '\s+', '', 'g'));
  v_booking_id uuid;
  v_slug text;
  v_attempts int;
BEGIN
  IF v_phone !~ '^\+947[0-9]{8}$' THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'code', 'not_found',
        'message', 'We could not find a booking with those details.'
      )
    );
  END IF;

  DELETE FROM public.phone_lookup_log
    WHERE created_at < now() - interval '1 day';

  SELECT count(*) INTO v_attempts
    FROM public.phone_lookup_log
   WHERE phone = v_phone
     AND created_at > now() - interval '10 minutes';

  IF v_attempts >= 8 THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'code', 'rate_limited',
        'message', 'Too many lookups. Please wait a few minutes and try again.'
      )
    );
  END IF;

  INSERT INTO public.phone_lookup_log (phone) VALUES (v_phone);

  SELECT b.id, s.slug INTO v_booking_id, v_slug
    FROM public.bookings b
    JOIN public.shops s ON s.id = b.shop_id
   WHERE b.customer_phone_e164 = v_phone
     AND b.reference = v_reference
     AND s.status <> 'pending'
     AND b.starts_at > now() - interval '30 days'
   ORDER BY b.starts_at DESC
   LIMIT 1;

  IF v_booking_id IS NULL THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'code', 'not_found',
        'message', 'We could not find a booking with those details.'
      )
    );
  END IF;

  UPDATE public.bookings
     SET manage_token_hash = p_new_token_hash,
         updated_at = now()
   WHERE id = v_booking_id;

  RETURN jsonb_build_object(
    'shopSlug', v_slug,
    'booking', public.booking_view_json(v_booking_id)
  );
END;
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.lookup_booking_by_phone(text, text, text) FROM PUBLIC;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.lookup_booking_by_phone(text, text, text) TO anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.lookup_booking_by_phone(text, text, text) TO authenticated';
  END IF;
END
$$;
--> statement-breakpoint

NOTIFY pgrst, 'reload schema';
