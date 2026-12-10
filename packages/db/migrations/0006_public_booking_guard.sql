-- ---------------------------------------------------------------------------
-- Public booking guard (static / GitHub Pages build)
--
-- The static build has no API server, so the browser will call the
-- `public-booking` Edge Function, which verifies Cloudflare Turnstile and
-- rate-limits attempts before invoking create_public_booking with the service
-- role. This migration adds the attempt ledger and removes the anon shortcut
-- so the checks cannot be skipped by calling the RPC directly.
--
-- Apply in this order, only once the pieces are ready:
--   1. supabase functions deploy public-booking   (with TURNSTILE_SECRET_KEY)
--   2. deploy the web build that calls the function
--   3. apply this migration (revokes direct anon EXECUTE)
-- Applying it first breaks booking creation for already-deployed clients.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.booking_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip_hash text NOT NULL,
  shop_id uuid REFERENCES public.shops(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS booking_attempts_ip_time_idx
  ON public.booking_attempts (ip_hash, created_at DESC);
--> statement-breakpoint

ALTER TABLE public.booking_attempts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.booking_attempts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.booking_attempts FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, DELETE ON TABLE public.booking_attempts TO service_role';
  END IF;
END
$$;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relname = 'booking_attempts_id_seq') THEN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'REVOKE ALL ON SEQUENCE public.booking_attempts_id_seq FROM anon';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'REVOKE ALL ON SEQUENCE public.booking_attempts_id_seq FROM authenticated';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'GRANT USAGE ON SEQUENCE public.booking_attempts_id_seq TO service_role';
    END IF;
  END IF;
END
$$;
--> statement-breakpoint

/* Records one attempt for the hashed client IP and reports whether it is
 * within the allowance. Called only by the Edge Function (service role). */
CREATE OR REPLACE FUNCTION public.claim_booking_attempt(
  p_ip_hash text,
  p_slug text,
  p_limit integer DEFAULT 20,
  p_window_seconds integer DEFAULT 600
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_shop_id uuid;
  v_count integer;
BEGIN
  IF p_ip_hash IS NULL OR length(p_ip_hash) < 16 THEN
    RETURN false;
  END IF;

  SELECT id INTO v_shop_id FROM public.shops WHERE slug = p_slug;

  /* Keep the ledger small without a separate maintenance job. */
  IF random() < 0.01 THEN
    DELETE FROM public.booking_attempts
     WHERE created_at < now() - interval '1 day';
  END IF;

  INSERT INTO public.booking_attempts (ip_hash, shop_id)
  VALUES (p_ip_hash, v_shop_id);

  SELECT count(*) INTO v_count
    FROM public.booking_attempts
   WHERE ip_hash = p_ip_hash
     AND created_at > now() - make_interval(secs => greatest(p_window_seconds, 1));

  RETURN v_count <= greatest(p_limit, 1);
END
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.claim_booking_attempt(text, text, integer, integer) FROM PUBLIC;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.claim_booking_attempt(text, text, integer, integer) TO service_role';
  END IF;
END
$$;
--> statement-breakpoint

/* Direct booking creation from anonymous browsers must go through the guarded
 * Edge Function. The API server connects as the database owner and is not
 * affected. Guarded because the RPC is defined outside this repo's history. */
DO $$
BEGIN
  IF to_regprocedure(
    'public.create_public_booking(text, uuid, uuid, timestamp with time zone, text, text, text, text, text, text)'
  ) IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.create_public_booking(text, uuid, uuid, timestamp with time zone, text, text, text, text, text, text) FROM PUBLIC';
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'GRANT EXECUTE ON FUNCTION public.create_public_booking(text, uuid, uuid, timestamp with time zone, text, text, text, text, text, text) TO service_role';
    END IF;
  END IF;
END
$$;
