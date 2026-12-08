/**
 * Enables the static (GitHub Pages) build to talk to Supabase directly:
 *  - read-only RLS policies + grants for public catalogue/schedule tables
 *  - SECURITY DEFINER functions that own booking writes and manage links
 *
 * Idempotent; run with: node scripts/apply-public-static-sql.mjs
 */
import "dotenv/config";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });

const statements = [
  /* ---------------------------------------------------------------- */
  /* Public read access (RLS is deny-by-default from 0001_hardening)   */
  /* ---------------------------------------------------------------- */
  `GRANT SELECT ON TABLE
     public.shops, public.shop_settings, public.services, public.staff,
     public.staff_services, public.working_hours, public.shop_closures,
     public.time_blocks
   TO anon, authenticated`,

  `DROP POLICY IF EXISTS public_read_shops ON public.shops;
   CREATE POLICY public_read_shops ON public.shops
     FOR SELECT TO anon, authenticated
     USING (status <> 'pending')`,

  `DROP POLICY IF EXISTS public_read_shop_settings ON public.shop_settings;
   CREATE POLICY public_read_shop_settings ON public.shop_settings
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_services ON public.services;
   CREATE POLICY public_read_services ON public.services
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_staff ON public.staff;
   CREATE POLICY public_read_staff ON public.staff
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_staff_services ON public.staff_services;
   CREATE POLICY public_read_staff_services ON public.staff_services
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_working_hours ON public.working_hours;
   CREATE POLICY public_read_working_hours ON public.working_hours
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_shop_closures ON public.shop_closures;
   CREATE POLICY public_read_shop_closures ON public.shop_closures
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  `DROP POLICY IF EXISTS public_read_time_blocks ON public.time_blocks;
   CREATE POLICY public_read_time_blocks ON public.time_blocks
     FOR SELECT TO anon, authenticated
     USING (EXISTS (SELECT 1 FROM public.shops s WHERE s.id = shop_id AND s.status <> 'pending'))`,

  /* ---------------------------------------------------------------- */
  /* Busy ranges: no customer data leaves the database                 */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.public_busy_ranges(
     p_shop_id uuid, p_from timestamptz, p_to timestamptz
   )
   RETURNS TABLE (staff_id uuid, starts_at timestamptz, ends_at timestamptz, occupies_until timestamptz)
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT b.staff_id, b.starts_at, b.ends_at, b.occupies_until
     FROM public.bookings b
     JOIN public.shops s ON s.id = b.shop_id
     WHERE b.shop_id = p_shop_id
       AND s.status <> 'pending'
       AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
       AND b.starts_at < p_to
       AND b.occupies_until > p_from
   $$`,

  /* ---------------------------------------------------------------- */
  /* Canonical booking JSON (mirrors toBookingView)                    */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.booking_view_json(p_booking_id uuid)
   RETURNS jsonb
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT jsonb_build_object(
       'id', b.id,
       'reference', b.reference,
       'status', b.status,
       'source', b.source,
       'startsAt', to_char(b.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       'endsAt', to_char(b.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       'createdAt', to_char(b.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       'serviceId', b.service_id,
       'serviceName', b.service_name,
       'staffId', b.staff_id,
       'staffName', st.display_name,
       'durationMinutes', b.duration_minutes,
       'servicePriceCents', b.service_price_cents,
       'appointmentFeeCents', b.appointment_fee_cents,
       'totalCents', b.total_cents,
       'customerName', b.customer_name,
       'customerPhone', b.customer_phone_e164,
       'customerNote', b.customer_note,
       'internalNote', NULL,
       'cancelledBy', b.cancelled_by,
       'cancelReason', b.cancel_reason,
       'canCancel', (
         b.status IN ('pending', 'confirmed')
         AND s2.allow_customer_cancel
         AND (extract(epoch FROM (b.starts_at - now())) / 60) >= s2.cancel_cutoff_minutes
       ),
       'canReschedule', (
         b.status IN ('pending', 'confirmed')
         AND s2.allow_customer_reschedule
         AND (extract(epoch FROM (b.starts_at - now())) / 60) >= s2.reschedule_cutoff_minutes
       ),
       'shop', jsonb_build_object(
         'id', s.id,
         'slug', s.slug,
         'name', s.name,
         'logoUrl', s.logo_url,
         'accentColor', s.accent_color,
         'addressLine', s.address_line,
         'city', s.city,
         'phone', s.phone,
         'whatsappNumber', s.whatsapp_number,
         'timezone', s.timezone,
         'currency', s.currency,
         'feePolicy', s2.fee_policy,
         'feePolicyText', s2.fee_policy_text,
         'allowCustomerCancel', s2.allow_customer_cancel,
         'cancelCutoffMinutes', s2.cancel_cutoff_minutes,
         'allowCustomerReschedule', s2.allow_customer_reschedule,
         'rescheduleCutoffMinutes', s2.reschedule_cutoff_minutes
       )
     )
     FROM public.bookings b
     JOIN public.shops s ON s.id = b.shop_id
     JOIN public.shop_settings s2 ON s2.shop_id = b.shop_id
     LEFT JOIN public.staff st ON st.shop_id = b.shop_id AND st.id = b.staff_id
     WHERE b.id = p_booking_id
   $$`,

  /* ---------------------------------------------------------------- */
  /* Slot validation (mirrors generateSlots + assertStartAvailable)    */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.slot_check(
     p_shop_id uuid, p_staff_id uuid, p_service_id uuid,
     p_starts_at timestamptz, p_exclude_booking uuid
   )
   RETURNS text
   LANGUAGE plpgsql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_shop public.shops;
     v_settings public.shop_settings;
     v_service public.services;
     v_tz text;
     v_local timestamp;
     v_end_local timestamp;
     v_ends_at timestamptz;
     v_occ timestamptz;
     v_date date;
     v_weekday int;
     v_start_min int;
     v_end_min int;
     v_ok boolean;
   BEGIN
     SELECT * INTO v_shop FROM public.shops WHERE id = p_shop_id;
     IF NOT FOUND THEN RETURN 'Shop not found.'; END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = p_shop_id;
     IF NOT FOUND THEN RETURN 'Shop not found.'; END IF;
     SELECT * INTO v_service FROM public.services
       WHERE id = p_service_id AND shop_id = p_shop_id AND is_active;
     IF NOT FOUND THEN RETURN 'Service not found.'; END IF;

     v_tz := v_shop.timezone;
     v_local := p_starts_at AT TIME ZONE v_tz;
     v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends_at + make_interval(mins => v_settings.buffer_minutes);
     v_end_local := v_ends_at AT TIME ZONE v_tz;
     v_date := v_local::date;

     IF p_starts_at < now() + make_interval(mins => v_settings.min_notice_minutes) THEN
       RETURN 'That time is too soon to book online. Please pick a later slot.';
     END IF;
     IF v_date > (now() AT TIME ZONE v_tz)::date + v_settings.max_advance_days THEN
       RETURN 'That date is further ahead than this shop accepts online.';
     END IF;

     IF EXISTS (
       SELECT 1 FROM public.shop_closures c
       WHERE c.shop_id = p_shop_id
         AND c.starts_on <= v_date AND c.ends_on >= v_date
         AND (c.staff_id IS NULL OR c.staff_id = p_staff_id)
     ) THEN
       RETURN 'The shop is closed at that time.';
     END IF;

     v_weekday := extract(isodow FROM v_local)::int;
     v_start_min := extract(hour FROM v_local)::int * 60 + extract(minute FROM v_local)::int;
     IF v_end_local::date = v_date THEN
       v_end_min := extract(hour FROM v_end_local)::int * 60 + extract(minute FROM v_end_local)::int;
     ELSIF v_end_local::time = '00:00:00' THEN
       v_end_min := 1440;
     ELSE
       RETURN 'That time runs past closing.';
     END IF;

     WITH shop_w AS (
       SELECT start_minute, end_minute FROM public.working_hours
       WHERE shop_id = p_shop_id AND staff_id IS NULL AND weekday = v_weekday
     ), own_w AS (
       SELECT start_minute, end_minute FROM public.working_hours
       WHERE shop_id = p_shop_id AND staff_id = p_staff_id AND weekday = v_weekday
     ), any_own AS (
       SELECT EXISTS (
         SELECT 1 FROM public.working_hours
         WHERE shop_id = p_shop_id AND staff_id = p_staff_id
       ) AS v
     )
     SELECT EXISTS (
       SELECT 1
       FROM any_own a, shop_w s
       LEFT JOIN own_w o ON true
       WHERE CASE
         WHEN NOT a.v THEN
           v_start_min >= s.start_minute AND v_end_min <= s.end_minute
         ELSE
           o.start_minute IS NOT NULL
           AND v_start_min >= GREATEST(s.start_minute, o.start_minute)
           AND v_end_min <= LEAST(s.end_minute, o.end_minute)
       END
     ) INTO v_ok;
     IF NOT v_ok THEN
       RETURN 'That time is outside opening hours.';
     END IF;

     IF EXISTS (
       SELECT 1 FROM public.time_blocks tb
       WHERE tb.shop_id = p_shop_id AND tb.staff_id = p_staff_id
         AND tb.starts_at < v_occ AND tb.ends_at > p_starts_at
     ) THEN
       RETURN 'That barber has a break or errand blocked at that time.';
     END IF;

     IF EXISTS (
       SELECT 1 FROM public.bookings b
       WHERE b.shop_id = p_shop_id AND b.staff_id = p_staff_id
         AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
         AND b.starts_at < v_occ AND b.occupies_until > p_starts_at
         AND (p_exclude_booking IS NULL OR b.id <> p_exclude_booking)
     ) THEN
       RETURN 'That time was just taken. Please pick another slot.';
     END IF;

     RETURN NULL;
   END;
   $$`,

  /* ---------------------------------------------------------------- */
  /* Create booking                                                    */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.create_public_booking(
     p_slug text, p_service_id uuid, p_staff_id uuid, p_starts_at timestamptz,
     p_customer_name text, p_customer_phone text, p_note text,
     p_idempotency_key text, p_token_hash text
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_shop public.shops;
     v_settings public.shop_settings;
     v_service public.services;
     v_existing public.bookings;
     v_candidate record;
     v_chosen uuid;
     v_linked int := 0;
     v_ends timestamptz;
     v_occ timestamptz;
     v_customer_id uuid;
     v_ref text;
     v_status public.booking_status;
     v_fee int;
     v_attempt int := 0;
     v_day_start timestamptz;
     v_active int;
     v_reason text;
     v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
   BEGIN
     IF p_customer_name IS NULL OR length(btrim(p_customer_name)) < 2 THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'validation_error', 'message', 'Enter the customer name.'));
     END IF;
     IF p_customer_phone IS NULL OR p_customer_phone !~ '^\\+947[0-9]{8}$' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'validation_error', 'message', 'Enter a valid Sri Lankan phone number.'));
     END IF;

     SELECT * INTO v_shop FROM public.shops WHERE slug = p_slug;
     IF NOT FOUND OR v_shop.status = 'pending' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     IF v_shop.status <> 'active' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'shop_suspended', 'message', 'This shop is not taking bookings right now.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_shop.id;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     SELECT * INTO v_service FROM public.services
       WHERE id = p_service_id AND shop_id = v_shop.id AND is_active;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Service not found.'));
     END IF;

     IF p_idempotency_key IS NOT NULL THEN
       SELECT * INTO v_existing FROM public.bookings
         WHERE shop_id = v_shop.id AND idempotency_key = p_idempotency_key LIMIT 1;
       IF FOUND THEN
         RETURN jsonb_build_object('reference', v_existing.reference, 'reused', true);
       END IF;
     END IF;

     v_ends := p_starts_at + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends + make_interval(mins => v_settings.buffer_minutes);

     SELECT count(*) INTO v_active FROM public.bookings b
       WHERE b.shop_id = v_shop.id
         AND b.customer_phone_e164 = p_customer_phone
         AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
         AND b.ends_at > now();
     IF v_active >= v_settings.max_active_bookings_per_phone THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'booking_limit_reached',
         'message', format('You already have %s active bookings at this shop. Cancel one first or call the shop.', v_settings.max_active_bookings_per_phone)
       ));
     END IF;

     v_day_start := ((p_starts_at AT TIME ZONE v_shop.timezone)::date::timestamp) AT TIME ZONE v_shop.timezone;

     SELECT count(*) INTO v_linked FROM public.staff_services ss
       WHERE ss.shop_id = v_shop.id AND ss.service_id = v_service.id
         AND (p_staff_id IS NULL OR ss.staff_id = p_staff_id);
     IF v_linked = 0 THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', 'No barber offers this service at that time.'));
     END IF;

     FOR v_candidate IN
       SELECT st.id,
              (SELECT count(*) FROM public.bookings b
                 WHERE b.shop_id = v_shop.id AND b.staff_id = st.id
                   AND b.starts_at >= v_day_start
                   AND b.starts_at < v_day_start + interval '1 day'
                   AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress', 'completed', 'no_show')
              ) AS day_count,
              st.sort_order, st.display_name
       FROM public.staff st
       JOIN public.staff_services ss
         ON ss.shop_id = st.shop_id AND ss.staff_id = st.id AND ss.service_id = v_service.id
       WHERE st.shop_id = v_shop.id AND st.is_active
         AND (p_staff_id IS NULL OR st.id = p_staff_id)
       ORDER BY day_count, st.sort_order, st.display_name
     LOOP
       v_reason := public.slot_check(v_shop.id, v_candidate.id, v_service.id, p_starts_at, NULL);
       IF v_reason IS NULL THEN
         v_chosen := v_candidate.id;
         EXIT;
       END IF;
     END LOOP;

     IF v_chosen IS NULL THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', 'That time was just taken. Please pick another slot.'));
     END IF;

     INSERT INTO public.customers (shop_id, full_name, phone_e164, last_booking_at)
     VALUES (v_shop.id, btrim(p_customer_name), p_customer_phone, p_starts_at)
     ON CONFLICT (shop_id, phone_e164)
     DO UPDATE SET full_name = EXCLUDED.full_name, last_booking_at = EXCLUDED.last_booking_at
     RETURNING id INTO v_customer_id;

     v_fee := COALESCE(v_service.appointment_fee_cents, v_settings.appointment_fee_cents);
     v_status := CASE WHEN v_settings.booking_mode = 'approval' THEN 'pending'::public.booking_status ELSE 'confirmed'::public.booking_status END;

     LOOP
       v_attempt := v_attempt + 1;
       v_ref := 'BK-' || substr(v_alphabet, 1 + floor(random() * 32)::int, 1)
                       || substr(v_alphabet, 1 + floor(random() * 32)::int, 1)
                       || substr(v_alphabet, 1 + floor(random() * 32)::int, 1)
                       || substr(v_alphabet, 1 + floor(random() * 32)::int, 1)
                       || substr(v_alphabet, 1 + floor(random() * 32)::int, 1)
                       || substr(v_alphabet, 1 + floor(random() * 32)::int, 1);
       BEGIN
         INSERT INTO public.bookings (
           shop_id, reference, staff_id, service_id, customer_id,
           customer_name, customer_phone_e164, starts_at, ends_at, occupies_until,
           status, source, service_name, duration_minutes,
           service_price_cents, appointment_fee_cents, total_cents,
           customer_note, manage_token_hash, idempotency_key
         ) VALUES (
           v_shop.id, v_ref, v_chosen, v_service.id, v_customer_id,
           btrim(p_customer_name), p_customer_phone, p_starts_at, v_ends, v_occ,
           v_status, 'online', v_service.name, v_service.duration_minutes,
           v_service.price_cents, v_fee, v_service.price_cents + v_fee,
           NULLIF(btrim(COALESCE(p_note, '')), ''), p_token_hash, p_idempotency_key
         );
         RETURN jsonb_build_object('reference', v_ref, 'reused', false);
       EXCEPTION
         WHEN exclusion_violation THEN
           RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', 'That time was just taken. Please pick another slot.'));
         WHEN unique_violation THEN
           IF v_attempt >= 6 THEN RAISE; END IF;
       END;
     END LOOP;
   END;
   $$`,

  /* ---------------------------------------------------------------- */
  /* Manage link: read / cancel / reschedule / lookup                  */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.get_booking_by_token(p_token_hash text)
   RETURNS jsonb
   LANGUAGE plpgsql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings
       WHERE manage_token_hash = p_token_hash LIMIT 1;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Booking not found.'));
     END IF;
     IF now() > v_booking.starts_at + interval '30 days' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'This booking link has expired. Ask the shop for help.'));
     END IF;
     RETURN jsonb_build_object('booking', public.booking_view_json(v_booking.id));
   END;
   $$`,

  `CREATE OR REPLACE FUNCTION public.cancel_booking_by_token(p_token_hash text, p_reason text)
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
     v_settings public.shop_settings;
     v_minutes numeric;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings
       WHERE manage_token_hash = p_token_hash LIMIT 1;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Booking not found.'));
     END IF;
     IF now() > v_booking.starts_at + interval '30 days' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'This booking link has expired. Ask the shop for help.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_booking.shop_id;
     v_minutes := extract(epoch FROM (v_booking.starts_at - now())) / 60;

     IF v_booking.status NOT IN ('pending', 'confirmed') THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict',
         'message', format('This booking is %s and can no longer be changed online.', replace(v_booking.status::text, '_', ' '))));
     END IF;
     IF NOT v_settings.allow_customer_cancel THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict', 'message', 'The shop does not allow online cancellation. Please call the shop.'));
     END IF;
     IF v_minutes < v_settings.cancel_cutoff_minutes THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict', 'message', 'The online cancellation window has passed. Please call the shop.'));
     END IF;

     UPDATE public.bookings
       SET status = 'cancelled', cancelled_by = 'customer',
           cancel_reason = NULLIF(btrim(COALESCE(p_reason, '')), ''), updated_at = now()
       WHERE id = v_booking.id;
     INSERT INTO public.booking_status_history (
       shop_id, booking_id, from_status, to_status, changed_by_kind, note
     ) VALUES (
       v_booking.shop_id, v_booking.id, v_booking.status, 'cancelled', 'customer',
       NULLIF(btrim(COALESCE(p_reason, '')), '')
     );
     RETURN jsonb_build_object('booking', public.booking_view_json(v_booking.id));
   END;
   $$`,

  `CREATE OR REPLACE FUNCTION public.reschedule_booking_by_token(p_token_hash text, p_starts_at timestamptz)
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
     v_settings public.shop_settings;
     v_service public.services;
     v_minutes numeric;
     v_ends timestamptz;
     v_occ timestamptz;
     v_reason text;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings
       WHERE manage_token_hash = p_token_hash LIMIT 1;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Booking not found.'));
     END IF;
     IF now() > v_booking.starts_at + interval '30 days' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'This booking link has expired. Ask the shop for help.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_booking.shop_id;
     v_minutes := extract(epoch FROM (v_booking.starts_at - now())) / 60;

     IF v_booking.status NOT IN ('pending', 'confirmed') THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict',
         'message', format('This booking is %s and can no longer be changed online.', replace(v_booking.status::text, '_', ' '))));
     END IF;
     IF NOT v_settings.allow_customer_reschedule THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict', 'message', 'The shop does not allow online rescheduling. Please call the shop.'));
     END IF;
     IF v_minutes < v_settings.reschedule_cutoff_minutes THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'conflict', 'message', 'The online rescheduling window has passed. Please call the shop.'));
     END IF;

     SELECT * INTO v_service FROM public.services
       WHERE id = v_booking.service_id AND shop_id = v_booking.shop_id AND is_active;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', 'This service is no longer bookable. Please call the shop.'));
     END IF;

     v_reason := public.slot_check(v_booking.shop_id, v_booking.staff_id, v_service.id, p_starts_at, v_booking.id);
     IF v_reason IS NOT NULL THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', v_reason));
     END IF;

     v_ends := p_starts_at + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends + make_interval(mins => v_settings.buffer_minutes);

     UPDATE public.bookings
       SET starts_at = p_starts_at, ends_at = v_ends, occupies_until = v_occ, updated_at = now()
       WHERE id = v_booking.id;
     RETURN jsonb_build_object('booking', public.booking_view_json(v_booking.id));
   END;
   $$`,

  `CREATE OR REPLACE FUNCTION public.lookup_public_booking(
     p_slug text, p_reference text, p_phone text, p_new_token_hash text
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_shop public.shops;
     v_booking public.bookings;
   BEGIN
     SELECT * INTO v_shop FROM public.shops WHERE slug = p_slug;
     IF NOT FOUND OR v_shop.status = 'pending' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     SELECT * INTO v_booking FROM public.bookings
       WHERE shop_id = v_shop.id AND reference = upper(btrim(p_reference)) LIMIT 1;
     IF NOT FOUND OR v_booking.customer_phone_e164 <> p_phone THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'not_found', 'message', 'We could not find a booking with those details.'));
     END IF;
     UPDATE public.bookings
       SET manage_token_hash = p_new_token_hash, updated_at = now()
       WHERE id = v_booking.id;
     RETURN jsonb_build_object('booking', public.booking_view_json(v_booking.id));
   END;
   $$`,

  /* ---------------------------------------------------------------- */
  /* Signed-in users: read their own profile, memberships, admin flag  */
  /* (backs the static build's /me)                                    */
  /* ---------------------------------------------------------------- */
  `GRANT SELECT ON TABLE public.platform_admins, public.shop_members TO authenticated;
   GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated`,

  `DROP POLICY IF EXISTS self_read_profile ON public.profiles;
   CREATE POLICY self_read_profile ON public.profiles
     FOR SELECT TO authenticated
     USING (id = auth.uid())`,

  `DROP POLICY IF EXISTS self_update_profile ON public.profiles;
   CREATE POLICY self_update_profile ON public.profiles
     FOR UPDATE TO authenticated
     USING (id = auth.uid())
     WITH CHECK (id = auth.uid())`,

  `DROP POLICY IF EXISTS self_read_platform_admin ON public.platform_admins;
   CREATE POLICY self_read_platform_admin ON public.platform_admins
     FOR SELECT TO authenticated
     USING (user_id = auth.uid())`,

  `DROP POLICY IF EXISTS self_read_shop_members ON public.shop_members;
   CREATE POLICY self_read_shop_members ON public.shop_members
     FOR SELECT TO authenticated
     USING (user_id = auth.uid())`,

  `DROP POLICY IF EXISTS member_read_shop ON public.shops;
   CREATE POLICY member_read_shop ON public.shops
     FOR SELECT TO authenticated
     USING (EXISTS (
       SELECT 1 FROM public.shop_members m
       WHERE m.shop_id = id AND m.user_id = auth.uid() AND m.is_active
     ))`,

  `DROP POLICY IF EXISTS member_read_staff ON public.staff;
   CREATE POLICY member_read_staff ON public.staff
     FOR SELECT TO authenticated
     USING (EXISTS (
       SELECT 1 FROM public.shop_members m
       WHERE m.shop_id = staff.shop_id AND m.user_id = auth.uid() AND m.is_active
     ))`,

  /* ---------------------------------------------------------------- */
  /* Function privileges                                               */
  /* ---------------------------------------------------------------- */
  `REVOKE ALL ON FUNCTION public.booking_view_json(uuid) FROM PUBLIC, anon, authenticated;
   REVOKE ALL ON FUNCTION public.slot_check(uuid, uuid, uuid, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.public_busy_ranges(uuid, timestamptz, timestamptz) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.create_public_booking(text, uuid, uuid, timestamptz, text, text, text, text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.get_booking_by_token(text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.cancel_booking_by_token(text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.reschedule_booking_by_token(text, timestamptz) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.lookup_public_booking(text, text, text, text) TO anon, authenticated;`,

  // PostgREST caches the schema; this asks it to pick up the new functions.
  `NOTIFY pgrst, 'reload schema'`,
];

try {
  await sql.begin(async (tx) => {
    for (const statement of statements) {
      await tx.unsafe(statement);
    }
  });
  console.log("public static SQL applied");
} catch (error) {
  console.error("FAILED");
  console.error(error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
