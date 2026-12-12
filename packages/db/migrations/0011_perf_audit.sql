-- ---------------------------------------------------------------------------
-- Performance audit: single-round-trip read RPCs and missing indexes
--
-- These are additive only. They do not change any RLS policy, booking
-- constraint, or write path; the existing table queries keep working when a
-- client has not picked up the new functions yet.
-- ---------------------------------------------------------------------------

-- Accounts range reports filter completed jobs by completion day.
CREATE INDEX IF NOT EXISTS bookings_shop_completed_at_idx
  ON public.bookings (shop_id, completed_at DESC)
  WHERE status = 'completed';
--> statement-breakpoint

-- Phone lookup and the per-phone booking limit both match on the number.
CREATE INDEX IF NOT EXISTS bookings_phone_starts_idx
  ON public.bookings (customer_phone_e164, starts_at DESC);
--> statement-breakpoint

-- Admin shop creation resolves the owner profile by email.
CREATE INDEX IF NOT EXISTS profiles_email_idx
  ON public.profiles (email);
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- public_shop(slug): the whole public shop page in one round trip.
-- Mirrors the previous RLS-filtered queries: shops != pending, active
-- services/staff only, shop-level working hours.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.public_shop(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_shop public.shops;
  v_settings public.shop_settings;
BEGIN
  SELECT * INTO v_shop
  FROM public.shops
  WHERE slug = btrim(p_slug) AND status <> 'pending'
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_settings
  FROM public.shop_settings
  WHERE shop_id = v_shop.id;

  RETURN jsonb_build_object(
    'shop', to_jsonb(v_shop),
    'settings', to_jsonb(v_settings),
    'services', (
      SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.name), '[]'::jsonb)
      FROM public.services s
      WHERE s.shop_id = v_shop.id AND s.is_active
    ),
    'staff', (
      SELECT COALESCE(jsonb_agg(to_jsonb(st) ORDER BY st.sort_order, st.display_name), '[]'::jsonb)
      FROM public.staff st
      WHERE st.shop_id = v_shop.id AND st.is_active
    ),
    'staff_services', (
      SELECT COALESCE(
        jsonb_agg(jsonb_build_object('staff_id', ss.staff_id, 'service_id', ss.service_id)),
        '[]'::jsonb
      )
      FROM public.staff_services ss
      WHERE ss.shop_id = v_shop.id
    ),
    'working_hours', (
      SELECT COALESCE(jsonb_agg(to_jsonb(w) ORDER BY w.weekday, w.start_minute), '[]'::jsonb)
      FROM public.working_hours w
      WHERE w.shop_id = v_shop.id AND w.staff_id IS NULL
    )
  );
END;
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.public_shop(text) FROM PUBLIC;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.public_shop(text) TO anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.public_shop(text) TO authenticated';
  END IF;
END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- shop_bootstrap(shop_id): membership + shop + settings + staff for the
-- signed-in member. Returns NULL for anyone who is not an active member, so
-- the SECURITY DEFINER body keeps the same tenant isolation RLS enforced.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.shop_bootstrap(p_shop_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_member public.shop_members;
  v_shop public.shops;
  v_settings public.shop_settings;
  v_staff_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_member
  FROM public.shop_members
  WHERE shop_id = p_shop_id AND user_id = v_uid AND is_active
  LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_shop FROM public.shops WHERE id = p_shop_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = p_shop_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT st.id INTO v_staff_id
  FROM public.staff st
  WHERE st.shop_id = p_shop_id AND st.member_id = v_member.id
  LIMIT 1;

  RETURN jsonb_build_object(
    'membership', jsonb_build_object(
      'shopId', p_shop_id,
      'role', v_member.role,
      'memberId', v_member.id,
      'staffId', v_staff_id
    ),
    'shop', to_jsonb(v_shop),
    'settings', to_jsonb(v_settings),
    'staff', (
      SELECT COALESCE(jsonb_agg(to_jsonb(st) ORDER BY st.sort_order, st.display_name), '[]'::jsonb)
      FROM public.staff st
      WHERE st.shop_id = p_shop_id
    )
  );
END;
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.shop_bootstrap(uuid) FROM PUBLIC, anon;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.shop_bootstrap(uuid) TO authenticated';
  END IF;
END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- shop_customer_booking_counts(shop_id): one grouped row per customer instead
-- of streaming every booking.customer_id to the browser. Non-members get an
-- empty set.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.shop_customer_booking_counts(p_shop_id uuid)
RETURNS TABLE (customer_id uuid, booking_count bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $fn$
  SELECT b.customer_id, count(*)::bigint
  FROM public.bookings b
  WHERE b.shop_id = p_shop_id
    AND b.customer_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.shop_members m
      WHERE m.shop_id = p_shop_id
        AND m.user_id = auth.uid()
        AND m.is_active
    )
  GROUP BY b.customer_id
$fn$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.shop_customer_booking_counts(uuid) FROM PUBLIC, anon;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.shop_customer_booking_counts(uuid) TO authenticated';
  END IF;
END
$$;
--> statement-breakpoint

NOTIFY pgrst, 'reload schema';
