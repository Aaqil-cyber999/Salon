-- ---------------------------------------------------------------------------
-- Find a booking with only the phone number
--
-- The phone number is the identifier the customer actually remembers, so this
-- RPC returns every active-shop booking made with that number in the last 30
-- days (plus future ones). Each match gets a fresh manage token; only its
-- sha256 hash is stored, so the token can be used from the returned list but
-- never read back from the database.
--
-- This is deliberately a weaker proof than reference + phone: anyone who knows
-- the customer's number can see (and reschedule) those bookings. A per-phone
-- throttle (8 lookups / 10 minutes) limits casual abuse, but IP-level
-- protection still belongs at the Edge Function / Turnstile layer when it is
-- enabled.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.phone_lookup_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS phone_lookup_log_phone_created_idx
  ON public.phone_lookup_log (phone, created_at DESC);
--> statement-breakpoint

ALTER TABLE public.phone_lookup_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.phone_lookup_log FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.phone_lookup_log FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, DELETE ON TABLE public.phone_lookup_log TO service_role';
  END IF;
END
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.lookup_bookings_by_phone(p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_phone text := btrim(coalesce(p_phone, ''));
  v_row record;
  v_token text;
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
    SELECT b.id, s.slug
      FROM public.bookings b
      JOIN public.shops s ON s.id = b.shop_id
     WHERE b.customer_phone_e164 = v_phone
       AND s.status = 'active'
       AND b.starts_at > now() - interval '30 days'
     ORDER BY b.starts_at DESC
     LIMIT 20
  LOOP
    v_token := encode(extensions.gen_random_bytes(32), 'hex');

    UPDATE public.bookings
       SET manage_token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex'),
           updated_at = now()
     WHERE id = v_row.id;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'manageToken', v_token,
        'shopSlug', v_row.slug,
        'booking', public.booking_view_json(v_row.id)
      )
    );
  END LOOP;

  RETURN jsonb_build_object('bookings', v_items);
END;
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.lookup_bookings_by_phone(text) FROM PUBLIC;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.lookup_bookings_by_phone(text) TO anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.lookup_bookings_by_phone(text) TO authenticated';
  END IF;
END
$$;
