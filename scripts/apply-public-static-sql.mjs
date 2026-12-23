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
  /* Hybrid queue: per-day tokens and the walk-in toggle               */
  /* ---------------------------------------------------------------- */
  `ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS queue_token text;
   ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS customer_email text;
   ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS charge_cents integer;
   ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS tip_cents integer NOT NULL DEFAULT 0;
   ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS payment_method text;
   ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS completed_at timestamptz;
   UPDATE public.bookings SET completed_at = updated_at
    WHERE status = 'completed' AND completed_at IS NULL;
   UPDATE public.bookings SET charge_cents = total_cents
    WHERE status = 'completed' AND charge_cents IS NULL;
   DO $$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'bookings_charge_nonnegative'
     ) THEN
       ALTER TABLE public.bookings ADD CONSTRAINT bookings_charge_nonnegative
         CHECK (charge_cents IS NULL OR charge_cents >= 0);
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'bookings_tip_nonnegative'
     ) THEN
       ALTER TABLE public.bookings ADD CONSTRAINT bookings_tip_nonnegative
         CHECK (tip_cents >= 0);
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint WHERE conname = 'bookings_payment_method_check'
     ) THEN
       ALTER TABLE public.bookings ADD CONSTRAINT bookings_payment_method_check
         CHECK (payment_method IS NULL OR payment_method IN ('cash', 'card', 'transfer'));
     END IF;
   END
   $$;
   ALTER TABLE public.shop_settings ADD COLUMN IF NOT EXISTS allow_walk_ins boolean NOT NULL DEFAULT true;
   CREATE TABLE IF NOT EXISTS public.shop_queue_counters (
     shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
     day date NOT NULL,
     kind text NOT NULL CHECK (kind IN ('walkin', 'appointment')),
     last_number integer NOT NULL DEFAULT 0,
     PRIMARY KEY (shop_id, day, kind)
   );
   ALTER TABLE public.shop_queue_counters ENABLE ROW LEVEL SECURITY`,

  /* Walk-ins queue on arrival, so several can wait at once and they must not
   * consume a reserved slot. Keep the overlap guard for appointments only. */
  `ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_no_overlap;
   ALTER TABLE public.bookings ADD CONSTRAINT bookings_no_overlap
     EXCLUDE USING gist (
       staff_id WITH =,
       tstzrange(starts_at, occupies_until, '[)') WITH &&
     )
     WHERE (status IN ('pending', 'confirmed', 'arrived', 'in_progress')
            AND source <> 'walk_in')`,

  /* Backfill tokens for bookings created before the queue existed, then seed
   * the counters so new tokens continue after the highest issued number. */
  `DO $$
   DECLARE
     v_any boolean;
   BEGIN
     SELECT EXISTS (SELECT 1 FROM public.bookings WHERE queue_token IS NOT NULL)
       INTO v_any;
     IF NOT v_any THEN
       WITH ranked AS (
         SELECT b.id,
                (CASE WHEN b.source = 'walk_in' THEN 'W-' ELSE 'A-' END) ||
                lpad(
                  (row_number() OVER (
                    PARTITION BY b.shop_id,
                                 (b.starts_at AT TIME ZONE s.timezone)::date,
                                 (b.source = 'walk_in')
                    ORDER BY b.created_at, b.id
                  ))::text,
                  3, '0'
                ) AS token
         FROM public.bookings b
         JOIN public.shops s ON s.id = b.shop_id
       )
       UPDATE public.bookings b
         SET queue_token = r.token
         FROM ranked r
         WHERE b.id = r.id;
     END IF;

     INSERT INTO public.shop_queue_counters (shop_id, day, kind, last_number)
     SELECT b.shop_id,
            (b.starts_at AT TIME ZONE s.timezone)::date,
            CASE WHEN b.source = 'walk_in' THEN 'walkin' ELSE 'appointment' END,
            max((substr(b.queue_token, 3))::int)
     FROM public.bookings b
     JOIN public.shops s ON s.id = b.shop_id
     WHERE b.queue_token IS NOT NULL
     GROUP BY 1, 2, 3
     ON CONFLICT (shop_id, day, kind)
     DO UPDATE SET last_number = GREATEST(
       public.shop_queue_counters.last_number, EXCLUDED.last_number);
   END
   $$`,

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
       'queueToken', b.queue_token,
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
       'chargeCents', b.charge_cents,
       'tipCents', b.tip_cents,
       'paymentMethod', b.payment_method,
       'completedAt', CASE WHEN b.completed_at IS NULL THEN NULL
                           ELSE to_char(b.completed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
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
  /* Optional customer email widens the signature; drop the old overload so
   * PostgREST never has to choose between two candidates. */
  `DROP FUNCTION IF EXISTS public.create_public_booking(text, uuid, uuid, timestamptz, text, text, text, text, text)`,

  `CREATE OR REPLACE FUNCTION public.create_public_booking(
     p_slug text, p_service_id uuid, p_staff_id uuid, p_starts_at timestamptz,
     p_customer_name text, p_customer_phone text, p_note text,
     p_idempotency_key text, p_token_hash text,
     p_customer_email text DEFAULT NULL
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
     v_token_number int;
     v_token text;
   BEGIN
     IF p_customer_name IS NULL OR length(btrim(p_customer_name)) < 2 THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'validation_error', 'message', 'Enter the customer name.'));
     END IF;
     IF p_customer_phone IS NULL OR p_customer_phone !~ '^\\+947[0-9]{8}$' THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'validation_error', 'message', 'Enter a valid Sri Lankan phone number.'));
     END IF;
     IF p_customer_email IS NOT NULL
        AND (length(btrim(p_customer_email)) > 254
             OR btrim(p_customer_email) !~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$') THEN
       RETURN jsonb_build_object('error', jsonb_build_object('code', 'validation_error', 'message', 'Enter a valid email address.'));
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

     INSERT INTO public.shop_queue_counters AS c (shop_id, day, kind, last_number)
     VALUES (v_shop.id, (p_starts_at AT TIME ZONE v_shop.timezone)::date, 'appointment', 1)
     ON CONFLICT (shop_id, day, kind)
     DO UPDATE SET last_number = c.last_number + 1
     RETURNING last_number INTO v_token_number;
     v_token := 'A-' || lpad(v_token_number::text, 3, '0');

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
           shop_id, reference, queue_token, staff_id, service_id, customer_id,
           customer_name, customer_phone_e164, customer_email,
           starts_at, ends_at, occupies_until,
           status, source, service_name, duration_minutes,
           service_price_cents, appointment_fee_cents, total_cents,
           customer_note, manage_token_hash, idempotency_key
         ) VALUES (
           v_shop.id, v_ref, v_token, v_chosen, v_service.id, v_customer_id,
           btrim(p_customer_name), p_customer_phone,
           NULLIF(lower(btrim(COALESCE(p_customer_email, ''))), ''),
           p_starts_at, v_ends, v_occ,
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
  /* Public live queue + QR walk-in joining                            */
  /* ---------------------------------------------------------------- */
  /* Aggregate-only: never returns names, phones or ticket order.       */
  `CREATE OR REPLACE FUNCTION public.public_shop_queue(p_slug text)
   RETURNS jsonb
   LANGUAGE plpgsql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_shop public.shops;
     v_settings public.shop_settings;
     v_today date;
     v_in_chair int := 0;
     v_waiting int := 0;
     v_remaining numeric := 0;
     v_waiting_minutes numeric := 0;
     v_staff int := 0;
     v_has_hours boolean := false;
     v_open_today boolean := false;
     v_wait int := 0;
     v_barbers jsonb := '[]'::jsonb;
   BEGIN
     SELECT * INTO v_shop FROM public.shops
       WHERE slug = p_slug AND status <> 'pending';
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_shop.id;
     v_today := (now() AT TIME ZONE v_shop.timezone)::date;

     /* A customer waiting for a chair is counted however they got there:
      * QR walk-ins, checked-in appointments, or manual check-ins. This is
      * the same set the dashboard's Today page shows. */
     SELECT
       count(*) FILTER (WHERE b.status = 'in_progress'),
       count(*) FILTER (WHERE b.status = 'arrived'
                          OR (b.source = 'walk_in' AND b.status = 'confirmed')),
       COALESCE(sum(GREATEST(0, EXTRACT(EPOCH FROM (b.ends_at - now())) / 60))
         FILTER (WHERE b.status = 'in_progress'), 0),
       COALESCE(sum(b.duration_minutes + COALESCE(v_settings.buffer_minutes, 0))
         FILTER (WHERE b.status = 'arrived'
                   OR (b.source = 'walk_in' AND b.status = 'confirmed')), 0)
     INTO v_in_chair, v_waiting, v_remaining, v_waiting_minutes
     FROM public.bookings b
     WHERE b.shop_id = v_shop.id
       AND (b.starts_at AT TIME ZONE v_shop.timezone)::date = v_today
       AND b.status IN ('arrived', 'in_progress', 'confirmed');

     SELECT count(*) INTO v_staff FROM public.staff
       WHERE shop_id = v_shop.id AND is_active;

     SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'id', st.id,
              'name', st.display_name,
              'inChair', COALESCE(q.in_chair, 0),
              'waiting', COALESCE(q.waiting, 0)
            ) ORDER BY st.sort_order, st.display_name), '[]'::jsonb)
       INTO v_barbers
     FROM public.staff st
     LEFT JOIN (
       SELECT b.staff_id,
              count(*) FILTER (WHERE b.status = 'in_progress') AS in_chair,
              count(*) FILTER (WHERE b.status = 'arrived'
                                 OR (b.source = 'walk_in' AND b.status = 'confirmed')) AS waiting
       FROM public.bookings b
       WHERE b.shop_id = v_shop.id
         AND (b.starts_at AT TIME ZONE v_shop.timezone)::date = v_today
         AND b.status IN ('arrived', 'in_progress', 'confirmed')
       GROUP BY b.staff_id
     ) q ON q.staff_id = st.id
     WHERE st.shop_id = v_shop.id AND st.is_active;

     SELECT EXISTS (
       SELECT 1 FROM public.working_hours WHERE shop_id = v_shop.id
     ), EXISTS (
       SELECT 1 FROM public.working_hours
       WHERE shop_id = v_shop.id AND staff_id IS NULL
         AND weekday = EXTRACT(ISODOW FROM (now() AT TIME ZONE v_shop.timezone))::int
     ) INTO v_has_hours, v_open_today;

     v_wait := CEIL(
       (v_remaining + v_waiting_minutes) / GREATEST(v_staff, 1)
     )::int;

     RETURN jsonb_build_object(
       'allowWalkIns', COALESCE(v_settings.allow_walk_ins, true),
       'walkInsWaiting', v_waiting,
       'inChair', v_in_chair,
       'barbers', v_barbers,
       'estimatedWaitMinutes', GREATEST(v_wait, 0),
       'isOpen', v_shop.status = 'active' AND (v_open_today OR NOT v_has_hours),
       'updatedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     );
   END;
   $$`,

  /* Queue position for one walk-in ticket; keyed by the customer's private
   * manage token so no ticket order or personal data leaves the database. */
  `CREATE OR REPLACE FUNCTION public.public_walkin_status(p_token_hash text)
   RETURNS jsonb
   LANGUAGE plpgsql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
     v_shop public.shops;
     v_settings public.shop_settings;
     v_staff_name text;
     v_day date;
     v_position int := 0;
     v_ahead_minutes numeric := 0;
     v_remaining numeric := 0;
     v_wait int := 0;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings
       WHERE manage_token_hash = p_token_hash LIMIT 1;
     IF NOT FOUND OR v_booking.source <> 'walk_in' THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'We could not find that queue ticket.'));
     END IF;
     SELECT * INTO v_shop FROM public.shops WHERE id = v_booking.shop_id;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_booking.shop_id;
     SELECT display_name INTO v_staff_name FROM public.staff
       WHERE shop_id = v_booking.shop_id AND id = v_booking.staff_id;
     v_day := (v_booking.starts_at AT TIME ZONE v_shop.timezone)::date;

     IF v_booking.status = 'arrived' THEN
       /* Everyone checked in and waiting is ahead in line: earlier walk-in
        * tickets, plus appointment customers whose slot is already due.
        * Only this ticket's barber counts, so the position tracks that
        * barber's own line. */
       SELECT count(*),
              COALESCE(sum(b.duration_minutes + COALESCE(v_settings.buffer_minutes, 0)), 0)
         INTO v_position, v_ahead_minutes
       FROM public.bookings b
       WHERE b.shop_id = v_booking.shop_id
         AND b.staff_id = v_booking.staff_id
         AND (b.starts_at AT TIME ZONE v_shop.timezone)::date = v_day
         AND b.id <> v_booking.id
         AND b.status IN ('arrived', 'confirmed')
         AND (
           (b.source = 'walk_in'
            AND (b.created_at, b.id) < (v_booking.created_at, v_booking.id))
           OR (b.source <> 'walk_in' AND b.status = 'arrived' AND b.starts_at <= now())
         );
       v_position := v_position + 1;
     END IF;

     SELECT COALESCE(sum(GREATEST(0, EXTRACT(EPOCH FROM (b.ends_at - now())) / 60)), 0)
       INTO v_remaining
     FROM public.bookings b
     WHERE b.shop_id = v_booking.shop_id
       AND b.staff_id = v_booking.staff_id
       AND (b.starts_at AT TIME ZONE v_shop.timezone)::date = v_day
       AND b.status = 'in_progress';

     IF v_booking.status = 'arrived' THEN
       v_wait := CEIL(v_remaining + v_ahead_minutes)::int;
     END IF;

     RETURN jsonb_build_object(
       'token', v_booking.queue_token,
       'status', v_booking.status,
       'position', GREATEST(v_position, 0),
       'estimatedWaitMinutes', GREATEST(v_wait, 0),
       'serviceName', v_booking.service_name,
       'staffId', v_booking.staff_id,
       'staffName', v_staff_name,
       'joinedAt', to_char(v_booking.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       'shop', jsonb_build_object(
         'slug', v_shop.slug,
         'name', v_shop.name,
         'timezone', v_shop.timezone,
         'currency', v_shop.currency
       ),
       'updatedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     );
   END;
   $$`,

  /* Creates a real walk-in ticket for today so the shop dashboard sees it
   * immediately. The server owns the start time and ticket number. */
  `CREATE OR REPLACE FUNCTION public.create_public_walkin(
     p_slug text, p_service_id uuid, p_staff_id uuid,
     p_customer_name text, p_customer_phone text,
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
     v_staff uuid;
     v_customer_id uuid;
     v_phone text;
     v_start timestamptz;
     v_ends timestamptz;
     v_occ timestamptz;
     v_fee int;
     v_price int;
     v_service_name text;
     v_ref text;
     v_token_number int;
     v_token text;
     v_booking public.bookings;
     v_attempt int := 0;
     v_next timestamptz;
     v_i int;
     v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
   BEGIN
     SELECT * INTO v_shop FROM public.shops
       WHERE slug = p_slug AND status <> 'pending';
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     IF v_shop.status <> 'active' THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'shop_suspended', 'message', 'This shop is not accepting walk-ins right now.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = v_shop.id;
     IF NOT COALESCE(v_settings.allow_walk_ins, true) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'walk_ins_disabled',
         'message', 'Walk-ins are turned off for this shop. Book an appointment instead.'));
     END IF;
     /* Walk-ins no longer pick a service up front; the shop decides when the
      * customer is in the chair. The default service only supplies the
      * ticket's bookkeeping (duration for queue maths, FK and staff link). */
     IF p_service_id IS NULL THEN
       SELECT * INTO v_service FROM public.services
         WHERE shop_id = v_shop.id AND is_active
         ORDER BY sort_order, name LIMIT 1;
       IF NOT FOUND THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'not_found',
           'message', 'This shop has not set up any services yet.'));
       END IF;
       v_service_name := 'Walk-in';
       v_price := 0;
       v_fee := 0;
     ELSE
       SELECT * INTO v_service FROM public.services
         WHERE id = p_service_id AND shop_id = v_shop.id AND is_active;
       IF NOT FOUND THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'not_found', 'message', 'Service not found.'));
       END IF;
       v_service_name := v_service.name;
       v_price := v_service.price_cents;
       v_fee := COALESCE(v_service.appointment_fee_cents, v_settings.appointment_fee_cents);
     END IF;
     IF p_customer_name IS NULL OR length(btrim(p_customer_name)) < 2 THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'validation_error', 'message', 'Enter the customer name.'));
     END IF;
     v_phone := NULLIF(btrim(COALESCE(p_customer_phone, '')), '');
     IF v_phone IS NULL THEN
       v_phone := 'walkin:' || gen_random_uuid()::text;
     ELSIF length(v_phone) < 7 THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'validation_error', 'message', 'Enter a valid phone number.'));
     END IF;

     /* A retried submit returns the same ticket instead of joining twice. */
     IF p_idempotency_key IS NOT NULL THEN
       SELECT * INTO v_existing FROM public.bookings
         WHERE shop_id = v_shop.id AND idempotency_key = p_idempotency_key
           AND source = 'walk_in'
         LIMIT 1;
       IF FOUND THEN
         UPDATE public.bookings SET manage_token_hash = p_token_hash
           WHERE id = v_existing.id;
         RETURN jsonb_build_object(
           'booking', public.booking_view_json(v_existing.id),
           'queue', public.public_walkin_status(p_token_hash),
           'reused', true
         );
       END IF;
     END IF;

     SELECT st.id INTO v_staff
     FROM public.staff st
     LEFT JOIN public.staff_services ss
       ON ss.shop_id = st.shop_id AND ss.staff_id = st.id
      AND ss.service_id = v_service.id
     WHERE st.shop_id = v_shop.id AND st.is_active
       AND (p_staff_id IS NULL OR st.id = p_staff_id)
       AND (p_service_id IS NULL OR ss.staff_id IS NOT NULL)
     ORDER BY (
       SELECT count(*) FROM public.bookings b
       WHERE b.shop_id = v_shop.id AND b.staff_id = st.id
         AND (b.starts_at AT TIME ZONE v_shop.timezone)::date
             = (now() AT TIME ZONE v_shop.timezone)::date
         AND b.status IN ('arrived', 'in_progress')
     ) ASC, st.sort_order, st.display_name
     LIMIT 1;
     IF v_staff IS NULL THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable', 'message', 'That barber does not offer this service.'));
     END IF;

     /* Join the tail of that barber's active work so a second walk-in (or a
      * second QR scan) queues instead of failing the overlap constraint. */
     v_start := now();
     FOR v_i IN 1..50 LOOP
       SELECT max(b.occupies_until) INTO v_next
         FROM public.bookings b
        WHERE b.shop_id = v_shop.id
          AND b.staff_id = v_staff
          AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
          AND b.starts_at < v_start
              + make_interval(mins => v_service.duration_minutes + COALESCE(v_settings.buffer_minutes, 0))
          AND b.occupies_until > v_start;
       EXIT WHEN v_next IS NULL;
       v_start := v_next;
     END LOOP;

     v_ends := v_start + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends + make_interval(mins => v_settings.buffer_minutes);

     INSERT INTO public.customers (shop_id, full_name, phone_e164, last_booking_at)
     VALUES (v_shop.id, btrim(p_customer_name), v_phone, v_start)
     ON CONFLICT (shop_id, phone_e164)
     DO UPDATE SET full_name = EXCLUDED.full_name,
                   last_booking_at = EXCLUDED.last_booking_at
     RETURNING id INTO v_customer_id;

     INSERT INTO public.shop_queue_counters AS c (shop_id, day, kind, last_number)
     VALUES (v_shop.id, (v_start AT TIME ZONE v_shop.timezone)::date, 'walkin', 1)
     ON CONFLICT (shop_id, day, kind)
     DO UPDATE SET last_number = c.last_number + 1
     RETURNING last_number INTO v_token_number;
     v_token := 'W-' || lpad(v_token_number::text, 3, '0');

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
           shop_id, reference, queue_token, staff_id, service_id, customer_id,
           customer_name, customer_phone_e164, starts_at, ends_at, occupies_until,
           status, source, service_name, duration_minutes,
           service_price_cents, appointment_fee_cents, total_cents,
           manage_token_hash, idempotency_key
         ) VALUES (
           v_shop.id, v_ref, v_token, v_staff, v_service.id, v_customer_id,
           btrim(p_customer_name), v_phone, v_start, v_ends, v_occ,
           'arrived', 'walk_in', v_service_name, v_service.duration_minutes,
           v_price, v_fee, v_price + v_fee,
           p_token_hash, p_idempotency_key
         ) RETURNING * INTO v_booking;

         INSERT INTO public.booking_status_history (
           shop_id, booking_id, from_status, to_status,
           changed_by_kind, note
         ) VALUES (
           v_shop.id, v_booking.id, NULL, 'arrived', 'customer',
           'Walk-in joined from the shop QR'
         );

         RETURN jsonb_build_object(
           'booking', public.booking_view_json(v_booking.id),
           'queue', public.public_walkin_status(p_token_hash),
           'reused', false
         );
       EXCEPTION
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
     v_tz text;
     v_kind text;
     v_number integer;
     v_new_token text;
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

     /* Tokens are numbered per shop-local day. Moving to another day must
      * mint a new token there or the target day lists two "A-001"s. */
     SELECT s.timezone INTO v_tz FROM public.shops s WHERE s.id = v_booking.shop_id;
     IF (p_starts_at AT TIME ZONE v_tz)::date
        <> (v_booking.starts_at AT TIME ZONE v_tz)::date THEN
       v_kind := CASE
         WHEN v_booking.queue_token LIKE 'W-%' THEN 'walkin'
         WHEN v_booking.queue_token LIKE 'A-%' THEN 'appointment'
         WHEN v_booking.source = 'walk_in' AND v_booking.status = 'arrived' THEN 'walkin'
         ELSE 'appointment'
       END;
       INSERT INTO public.shop_queue_counters AS c (shop_id, day, kind, last_number)
       VALUES (v_booking.shop_id, (p_starts_at AT TIME ZONE v_tz)::date, v_kind, 1)
       ON CONFLICT (shop_id, day, kind)
       DO UPDATE SET last_number = c.last_number + 1
       RETURNING last_number INTO v_number;
       v_new_token := (CASE WHEN v_kind = 'walkin' THEN 'W-' ELSE 'A-' END)
         || lpad(v_number::text, 3, '0');
     END IF;

     BEGIN
       UPDATE public.bookings
         SET starts_at = p_starts_at, ends_at = v_ends, occupies_until = v_occ,
             queue_token = COALESCE(v_new_token, queue_token),
             updated_at = now()
         WHERE id = v_booking.id;
     EXCEPTION
       WHEN exclusion_violation THEN
         RETURN jsonb_build_object('error', jsonb_build_object('code', 'slot_unavailable', 'message', 'That time was just taken. Please pick another slot.'));
     END;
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
  /* Signed-in shop staff and platform admins: dashboard/admin access  */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.static_is_admin()
   RETURNS boolean
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT EXISTS (
       SELECT 1 FROM public.platform_admins WHERE user_id = auth.uid()
     )
   $$`,

  `CREATE OR REPLACE FUNCTION public.static_is_member(p_shop uuid)
   RETURNS boolean
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT EXISTS (
       SELECT 1 FROM public.shop_members
       WHERE shop_id = p_shop AND user_id = auth.uid() AND is_active
     )
   $$`,

  `CREATE OR REPLACE FUNCTION public.static_is_owner(p_shop uuid)
   RETURNS boolean
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT EXISTS (
       SELECT 1 FROM public.shop_members
       WHERE shop_id = p_shop AND user_id = auth.uid()
         AND is_active AND role = 'owner'
     )
   $$`,

  `CREATE OR REPLACE FUNCTION public.static_staff_id(p_shop uuid)
   RETURNS uuid
   LANGUAGE sql STABLE SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
     SELECT st.id
     FROM public.shop_members m
     JOIN public.staff st ON st.shop_id = m.shop_id AND st.member_id = m.id
     WHERE m.shop_id = p_shop AND m.user_id = auth.uid() AND m.is_active
     LIMIT 1
   $$`,

  `GRANT INSERT ON TABLE public.profiles TO authenticated`,

  `DROP POLICY IF EXISTS self_insert_profile ON public.profiles;
   CREATE POLICY self_insert_profile ON public.profiles
     FOR INSERT TO authenticated
     WITH CHECK (id = auth.uid())`,

  `DROP POLICY IF EXISTS admin_read_profiles ON public.profiles;
   CREATE POLICY admin_read_profiles ON public.profiles
     FOR SELECT TO authenticated
     USING (public.static_is_admin())`,

  `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
     public.shops, public.shop_settings, public.shop_members, public.staff,
     public.services, public.staff_services, public.working_hours,
     public.shop_closures, public.time_blocks, public.bookings,
     public.customers, public.booking_status_history
   TO authenticated`,

  `DROP POLICY IF EXISTS admin_all_shops ON public.shops;
   CREATE POLICY admin_all_shops ON public.shops
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_update_shop ON public.shops;
   CREATE POLICY owner_update_shop ON public.shops
     FOR UPDATE TO authenticated
     USING (public.static_is_owner(id))
     WITH CHECK (public.static_is_owner(id))`,

  // Owners may edit their profile, but suspension state is platform-staff
  // only. RLS alone allows any column update, so the trigger closes that hole
  // for end-user JWTs while leaving server connections untouched.
  `CREATE OR REPLACE FUNCTION public.guard_shop_status()
   RETURNS trigger
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   BEGIN
     IF auth.uid() IS NULL OR public.static_is_admin() THEN
       RETURN NEW;
     END IF;
     IF NEW.status IS DISTINCT FROM OLD.status
        OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at
        OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
       RAISE EXCEPTION 'Only platform admins can change shop status.'
         USING ERRCODE = '42501';
     END IF;
     RETURN NEW;
   END;
   $$`,

  `DROP TRIGGER IF EXISTS shops_guard_status ON public.shops;
   CREATE TRIGGER shops_guard_status
     BEFORE UPDATE ON public.shops
     FOR EACH ROW EXECUTE FUNCTION public.guard_shop_status()`,

  `REVOKE ALL ON FUNCTION public.guard_shop_status() FROM PUBLIC, anon, authenticated`,

  `DROP POLICY IF EXISTS admin_all_shop_settings ON public.shop_settings;
   CREATE POLICY admin_all_shop_settings ON public.shop_settings
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS member_read_shop_settings ON public.shop_settings;
   CREATE POLICY member_read_shop_settings ON public.shop_settings
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS owner_update_shop_settings ON public.shop_settings;
   CREATE POLICY owner_update_shop_settings ON public.shop_settings
     FOR UPDATE TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_shop_members ON public.shop_members;
   CREATE POLICY admin_all_shop_members ON public.shop_members
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS admin_all_staff ON public.staff;
   CREATE POLICY admin_all_staff ON public.staff
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_staff ON public.staff;
   CREATE POLICY owner_all_staff ON public.staff
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS member_read_services ON public.services;
   CREATE POLICY member_read_services ON public.services
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_services ON public.services;
   CREATE POLICY admin_all_services ON public.services
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_services ON public.services;
   CREATE POLICY owner_all_services ON public.services
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS member_read_staff_services ON public.staff_services;
   CREATE POLICY member_read_staff_services ON public.staff_services
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_staff_services ON public.staff_services;
   CREATE POLICY admin_all_staff_services ON public.staff_services
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_staff_services ON public.staff_services;
   CREATE POLICY owner_all_staff_services ON public.staff_services
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS member_read_working_hours ON public.working_hours;
   CREATE POLICY member_read_working_hours ON public.working_hours
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_working_hours ON public.working_hours;
   CREATE POLICY admin_all_working_hours ON public.working_hours
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_working_hours ON public.working_hours;
   CREATE POLICY owner_all_working_hours ON public.working_hours
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS staff_insert_working_hours ON public.working_hours;
   CREATE POLICY staff_insert_working_hours ON public.working_hours
     FOR INSERT TO authenticated
     WITH CHECK (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS staff_delete_working_hours ON public.working_hours;
   CREATE POLICY staff_delete_working_hours ON public.working_hours
     FOR DELETE TO authenticated
     USING (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS member_read_closures ON public.shop_closures;
   CREATE POLICY member_read_closures ON public.shop_closures
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_closures ON public.shop_closures;
   CREATE POLICY admin_all_closures ON public.shop_closures
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_closures ON public.shop_closures;
   CREATE POLICY owner_all_closures ON public.shop_closures
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS member_read_time_blocks ON public.time_blocks;
   CREATE POLICY member_read_time_blocks ON public.time_blocks
     FOR SELECT TO authenticated
     USING (public.static_is_member(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_time_blocks ON public.time_blocks;
   CREATE POLICY admin_all_time_blocks ON public.time_blocks
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_time_blocks ON public.time_blocks;
   CREATE POLICY owner_all_time_blocks ON public.time_blocks
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS staff_insert_time_blocks ON public.time_blocks;
   CREATE POLICY staff_insert_time_blocks ON public.time_blocks
     FOR INSERT TO authenticated
     WITH CHECK (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS staff_delete_time_blocks ON public.time_blocks;
   CREATE POLICY staff_delete_time_blocks ON public.time_blocks
     FOR DELETE TO authenticated
     USING (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_bookings ON public.bookings;
   CREATE POLICY admin_all_bookings ON public.bookings
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_all_bookings ON public.bookings;
   CREATE POLICY owner_all_bookings ON public.bookings
     FOR ALL TO authenticated
     USING (public.static_is_owner(shop_id))
     WITH CHECK (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS staff_read_bookings ON public.bookings;
   CREATE POLICY staff_read_bookings ON public.bookings
     FOR SELECT TO authenticated
     USING (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS staff_insert_bookings ON public.bookings;
   CREATE POLICY staff_insert_bookings ON public.bookings
     FOR INSERT TO authenticated
     WITH CHECK (staff_id = public.static_staff_id(shop_id))`,

  `DROP POLICY IF EXISTS staff_update_bookings ON public.bookings;
   CREATE POLICY staff_update_bookings ON public.bookings
     FOR UPDATE TO authenticated
     USING (staff_id = public.static_staff_id(shop_id))
     WITH CHECK (staff_id = public.static_staff_id(shop_id))`,

  // RLS cannot restrict columns. Staff move bookings through
  // shop_update_booking_status (SECURITY DEFINER), so direct staff edits are
  // limited here to status/cancellation fields; prices, times and customer
  // details stay immutable for them.
  `CREATE OR REPLACE FUNCTION public.guard_booking_staff_update()
   RETURNS trigger
   LANGUAGE plpgsql
   SET search_path = public, pg_temp
   AS $$
   BEGIN
     -- Direct PostgREST writes run as the authenticated role. SECURITY
     -- DEFINER RPCs (customer token flows) run as their owner and already
     -- validate their own inputs.
     IF current_user IS DISTINCT FROM 'authenticated'::name
        OR auth.uid() IS NULL
        OR public.static_is_admin()
        OR public.static_is_owner(OLD.shop_id) THEN
       RETURN NEW;
     END IF;
     IF (NEW.shop_id, NEW.reference, NEW.queue_token, NEW.staff_id,
         NEW.service_id, NEW.customer_id, NEW.customer_name, NEW.starts_at,
         NEW.ends_at, NEW.occupies_until, NEW.source, NEW.service_name,
         NEW.duration_minutes, NEW.service_price_cents,
         NEW.appointment_fee_cents, NEW.total_cents, NEW.customer_note,
         NEW.internal_note, NEW.manage_token_hash, NEW.idempotency_key,
         NEW.created_by_user_id, NEW.created_at)
        IS DISTINCT FROM
        (OLD.shop_id, OLD.reference, OLD.queue_token, OLD.staff_id,
         OLD.service_id, OLD.customer_id, OLD.customer_name, OLD.starts_at,
         OLD.ends_at, OLD.occupies_until, OLD.source, OLD.service_name,
         OLD.duration_minutes, OLD.service_price_cents,
         OLD.appointment_fee_cents, OLD.total_cents, OLD.customer_note,
         OLD.internal_note, OLD.manage_token_hash, OLD.idempotency_key,
         OLD.created_by_user_id, OLD.created_at) THEN
       RAISE EXCEPTION 'Staff can only update the status of their own bookings.'
         USING ERRCODE = '42501';
     END IF;
     RETURN NEW;
   END;
   $$`,

  `DROP TRIGGER IF EXISTS bookings_guard_staff_update ON public.bookings;
   CREATE TRIGGER bookings_guard_staff_update
     BEFORE UPDATE ON public.bookings
     FOR EACH ROW EXECUTE FUNCTION public.guard_booking_staff_update()`,

  `REVOKE ALL ON FUNCTION public.guard_booking_staff_update() FROM PUBLIC, anon, authenticated`,

  `DROP POLICY IF EXISTS member_read_customers ON public.customers;
   CREATE POLICY member_read_customers ON public.customers
     FOR SELECT TO authenticated
     USING (public.static_is_owner(shop_id))`,

  `DROP POLICY IF EXISTS admin_all_customers ON public.customers;
   CREATE POLICY admin_all_customers ON public.customers
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS admin_all_status_history ON public.booking_status_history;
   CREATE POLICY admin_all_status_history ON public.booking_status_history
     FOR ALL TO authenticated
     USING (public.static_is_admin()) WITH CHECK (public.static_is_admin())`,

  `DROP POLICY IF EXISTS owner_read_status_history ON public.booking_status_history;
   CREATE POLICY owner_read_status_history ON public.booking_status_history
     FOR SELECT TO authenticated
     USING (public.static_is_owner(shop_id))`,

  // Staff see history only for bookings assigned to them. The booking check is
  // repeated here because RLS on the parent table does not cascade.
  `DROP POLICY IF EXISTS staff_read_status_history ON public.booking_status_history;
   CREATE POLICY staff_read_status_history ON public.booking_status_history
     FOR SELECT TO authenticated
     USING (EXISTS (
       SELECT 1 FROM public.bookings b
       WHERE b.id = booking_id AND b.shop_id = shop_id
         AND b.staff_id = public.static_staff_id(shop_id)
     ))`,

  /* ---------------------------------------------------------------- */
  /* Dashboard RPCs                                                    */
  /* ---------------------------------------------------------------- */
  `CREATE OR REPLACE FUNCTION public.admin_create_shop(
     p_name text, p_slug text, p_owner_email text,
     p_timezone text DEFAULT 'Asia/Colombo', p_currency text DEFAULT 'LKR',
     p_phone text DEFAULT NULL, p_city text DEFAULT NULL,
     p_address_line text DEFAULT NULL, p_fee_cents integer DEFAULT 0
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_owner public.profiles;
     v_shop public.shops;
     v_member public.shop_members;
     v_slug text := lower(btrim(p_slug));
   BEGIN
     IF NOT public.static_is_admin() THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'forbidden', 'message', 'Platform admin access is required.'));
     END IF;
     IF EXISTS (SELECT 1 FROM public.shops WHERE slug = v_slug) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'conflict', 'message', 'That booking link is already taken.'));
     END IF;
     SELECT * INTO v_owner FROM public.profiles
       WHERE email = lower(btrim(p_owner_email)) LIMIT 1;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'validation_error',
         'message', 'That owner email has not signed up yet. Ask them to sign in once, then try again.'));
     END IF;

     INSERT INTO public.shops (
       slug, name, status, timezone, currency, phone, city, address_line
     ) VALUES (
       v_slug, btrim(p_name), 'active',
       COALESCE(NULLIF(btrim(p_timezone), ''), 'Asia/Colombo'),
       COALESCE(NULLIF(btrim(p_currency), ''), 'LKR'),
       NULLIF(btrim(p_phone), ''), NULLIF(btrim(p_city), ''),
       NULLIF(btrim(p_address_line), '')
     ) RETURNING * INTO v_shop;

     INSERT INTO public.shop_settings (shop_id, appointment_fee_cents)
       VALUES (v_shop.id, GREATEST(COALESCE(p_fee_cents, 0), 0));

     INSERT INTO public.shop_members (shop_id, user_id, role)
       VALUES (v_shop.id, v_owner.id, 'owner') RETURNING * INTO v_member;

     INSERT INTO public.staff (shop_id, member_id, display_name, sort_order)
       VALUES (
         v_shop.id, v_member.id,
         COALESCE(NULLIF(btrim(v_owner.full_name), ''), btrim(p_name)), 0
       );

     RETURN jsonb_build_object('shop', to_jsonb(v_shop));
   END;
   $$`,

  `CREATE OR REPLACE FUNCTION public.self_create_shop(
     p_name text, p_slug text, p_timezone text DEFAULT 'Asia/Colombo'
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_uid uuid := auth.uid();
     v_owner public.profiles;
     v_shop public.shops;
     v_member public.shop_members;
     v_slug text := lower(btrim(p_slug));
   BEGIN
     IF v_uid IS NULL THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'unauthorized', 'message', 'Please sign in again.'));
     END IF;

     SELECT * INTO v_owner FROM public.profiles WHERE id = v_uid;
     IF NOT FOUND THEN
       INSERT INTO public.profiles (id, email)
       SELECT au.id, COALESCE(au.email, v_uid::text || '@unknown.local')
       FROM auth.users au WHERE au.id = v_uid
       RETURNING * INTO v_owner;
     END IF;
     IF v_owner.id IS NULL THEN
       INSERT INTO public.profiles (id, email)
         VALUES (v_uid, v_uid::text || '@unknown.local')
         RETURNING * INTO v_owner;
     END IF;

     IF EXISTS (SELECT 1 FROM public.shops WHERE slug = v_slug) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'conflict', 'message', 'That booking link is already taken.'));
     END IF;

     INSERT INTO public.shops (slug, name, status, timezone)
     VALUES (
       v_slug, btrim(p_name), 'pending',
       COALESCE(NULLIF(btrim(p_timezone), ''), 'Asia/Colombo')
     ) RETURNING * INTO v_shop;

     INSERT INTO public.shop_settings (shop_id) VALUES (v_shop.id);

     INSERT INTO public.shop_members (shop_id, user_id, role)
       VALUES (v_shop.id, v_owner.id, 'owner') RETURNING * INTO v_member;

     INSERT INTO public.staff (shop_id, member_id, display_name, sort_order)
       VALUES (
         v_shop.id, v_member.id,
         COALESCE(NULLIF(btrim(v_owner.full_name), ''), btrim(p_name)), 0
       );

     RETURN jsonb_build_object(
       'shopId', v_shop.id, 'slug', v_shop.slug, 'status', v_shop.status);
   END;
   $$`,

  `CREATE OR REPLACE FUNCTION public.shop_create_booking(
     p_shop_id uuid, p_service_id uuid, p_staff_id uuid,
     p_starts_at timestamptz, p_customer_name text, p_customer_phone text,
     p_note text, p_now boolean
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_shop public.shops;
     v_settings public.shop_settings;
     v_service public.services;
     v_member public.shop_members;
     v_start timestamptz;
     v_ends timestamptz;
     v_occ timestamptz;
     v_customer_id uuid;
     v_phone text;
     v_status public.booking_status;
     v_fee int;
     v_ref text;
     v_kind text;
     v_token_number int;
     v_token text;
     v_booking public.bookings;
     v_attempt int := 0;
     v_next timestamptz;
     v_i int;
     v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
   BEGIN
     IF NOT public.static_is_member(p_shop_id) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     SELECT * INTO v_member FROM public.shop_members
       WHERE shop_id = p_shop_id AND user_id = auth.uid() AND is_active LIMIT 1;
     IF v_member.role = 'staff'
        AND public.static_staff_id(p_shop_id) IS DISTINCT FROM p_staff_id THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'forbidden', 'message', 'You can only add bookings to your own column.'));
     END IF;

     SELECT * INTO v_shop FROM public.shops WHERE id = p_shop_id;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Shop not found.'));
     END IF;
     IF v_shop.status <> 'active' THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'shop_suspended', 'message', 'This shop is not accepting bookings.'));
     END IF;
     SELECT * INTO v_settings FROM public.shop_settings WHERE shop_id = p_shop_id;
     SELECT * INTO v_service FROM public.services
       WHERE id = p_service_id AND shop_id = p_shop_id AND is_active;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Service not found.'));
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM public.staff_services
       WHERE shop_id = p_shop_id AND staff_id = p_staff_id AND service_id = p_service_id
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable', 'message', 'That barber does not offer this service.'));
     END IF;
     IF p_customer_name IS NULL OR length(btrim(p_customer_name)) < 1 THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'validation_error', 'message', 'Enter the customer name.'));
     END IF;

     /* Walk-ins queue on arrival and never reserve a future slot. The server
      * clock owns their start time so ordering cannot be spoofed by the app. */
     IF p_now AND NOT COALESCE(v_settings.allow_walk_ins, true) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'walk_ins_disabled',
         'message', 'Walk-ins are turned off for this shop. Book an appointment instead.'));
     END IF;
     /* A walk-in queues behind that barber's active work; it must never
      * overlap, otherwise a busy barber rejects every new arrival. */
     IF p_now THEN
       v_start := now();
       FOR v_i IN 1..50 LOOP
         SELECT max(b.occupies_until) INTO v_next
           FROM public.bookings b
          WHERE b.shop_id = p_shop_id
            AND b.staff_id = p_staff_id
            AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
            AND b.starts_at < v_start
                + make_interval(mins => v_service.duration_minutes + COALESCE(v_settings.buffer_minutes, 0))
            AND b.occupies_until > v_start;
         EXIT WHEN v_next IS NULL;
         v_start := v_next;
       END LOOP;
     ELSE
       v_start := p_starts_at;
     END IF;

     v_ends := v_start + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends + make_interval(mins => v_settings.buffer_minutes);
     v_phone := NULLIF(btrim(COALESCE(p_customer_phone, '')), '');
     IF v_phone IS NULL THEN
       v_phone := 'walkin:' || gen_random_uuid()::text;
     END IF;

     INSERT INTO public.customers (shop_id, full_name, phone_e164, last_booking_at)
     VALUES (p_shop_id, btrim(p_customer_name), v_phone, v_start)
     ON CONFLICT (shop_id, phone_e164)
     DO UPDATE SET full_name = EXCLUDED.full_name,
                   last_booking_at = EXCLUDED.last_booking_at
     RETURNING id INTO v_customer_id;

     v_fee := COALESCE(v_service.appointment_fee_cents, v_settings.appointment_fee_cents);
     v_status := CASE WHEN p_now THEN 'arrived'::public.booking_status
                      ELSE 'confirmed'::public.booking_status END;
     v_kind := CASE WHEN p_now THEN 'walkin' ELSE 'appointment' END;

     INSERT INTO public.shop_queue_counters AS c (shop_id, day, kind, last_number)
     VALUES (p_shop_id, (v_start AT TIME ZONE v_shop.timezone)::date, v_kind, 1)
     ON CONFLICT (shop_id, day, kind)
     DO UPDATE SET last_number = c.last_number + 1
     RETURNING last_number INTO v_token_number;
     v_token := (CASE WHEN p_now THEN 'W-' ELSE 'A-' END) || lpad(v_token_number::text, 3, '0');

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
           shop_id, reference, queue_token, staff_id, service_id, customer_id,
           customer_name, customer_phone_e164, starts_at, ends_at, occupies_until,
           status, source, service_name, duration_minutes,
           service_price_cents, appointment_fee_cents, total_cents,
           customer_note, created_by_user_id
         ) VALUES (
           p_shop_id, v_ref, v_token, p_staff_id, v_service.id, v_customer_id,
           btrim(p_customer_name), v_phone, v_start, v_ends, v_occ,
           v_status, (CASE WHEN p_now THEN 'walk_in' ELSE 'manual' END)::public.booking_source,
           v_service.name, v_service.duration_minutes,
           v_service.price_cents, v_fee, v_service.price_cents + v_fee,
           NULLIF(btrim(COALESCE(p_note, '')), ''), auth.uid()
         ) RETURNING * INTO v_booking;

         INSERT INTO public.booking_status_history (
           shop_id, booking_id, from_status, to_status,
           changed_by_kind, changed_by_user_id, note
         ) VALUES (
           p_shop_id, v_booking.id, NULL, v_status, 'shop_user', auth.uid(),
           CASE WHEN p_now THEN 'Walk-in joined the queue' ELSE 'Appointment added at the shop' END
         );

         RETURN jsonb_build_object(
           'booking', public.booking_view_json(v_booking.id));
       EXCEPTION
         WHEN exclusion_violation THEN
           RETURN jsonb_build_object('error', jsonb_build_object(
             'code', 'slot_unavailable',
             'message', 'That barber already has a booking then. Pick another time.'));
         WHEN unique_violation THEN
           IF v_attempt >= 6 THEN RAISE; END IF;
       END;
     END LOOP;
   END;
   $$`,

  `DROP FUNCTION IF EXISTS public.shop_update_booking_status(uuid, public.booking_status, text);
   CREATE OR REPLACE FUNCTION public.shop_update_booking_status(
     p_booking_id uuid,
     p_to public.booking_status,
     p_reason text,
     p_charge_cents integer DEFAULT NULL,
     p_tip_cents integer DEFAULT 0,
     p_payment_method text DEFAULT NULL
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
     v_member public.shop_members;
     v_allowed boolean;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Booking not found.'));
     END IF;
     IF NOT public.static_is_admin() THEN
       IF NOT public.static_is_member(v_booking.shop_id) THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'not_found', 'message', 'Booking not found.'));
       END IF;
       SELECT * INTO v_member FROM public.shop_members
         WHERE shop_id = v_booking.shop_id AND user_id = auth.uid() AND is_active LIMIT 1;
       IF v_member.role = 'staff'
          AND v_booking.staff_id IS DISTINCT FROM public.static_staff_id(v_booking.shop_id) THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'not_found', 'message', 'Booking not found.'));
       END IF;
     END IF;

     v_allowed := CASE v_booking.status
       WHEN 'pending' THEN p_to IN ('confirmed', 'rejected', 'cancelled')
       WHEN 'confirmed' THEN p_to IN ('arrived', 'in_progress', 'no_show', 'cancelled')
       WHEN 'arrived' THEN p_to IN ('in_progress', 'cancelled')
       WHEN 'in_progress' THEN p_to = 'completed'
       ELSE false
     END;

     IF NOT v_allowed THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'invalid_transition',
         'message', format(
           'A %s booking cannot be moved to %s.',
           replace(v_booking.status::text, '_', ' '),
           replace(p_to::text, '_', ' '))));
     END IF;

     /* Completion is the money moment: record what the customer actually
      * paid (it may differ from the quote) so reports have real income. */
     IF p_to = 'completed' THEN
       IF p_charge_cents IS NOT NULL AND p_charge_cents < 0 THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'validation_error', 'message', 'The charge cannot be negative.'));
       END IF;
       IF COALESCE(p_tip_cents, 0) < 0 THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'validation_error', 'message', 'The tip cannot be negative.'));
       END IF;
       IF p_payment_method IS NOT NULL
          AND p_payment_method NOT IN ('cash', 'card', 'transfer') THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'validation_error', 'message', 'Pick a valid payment method.'));
       END IF;
     END IF;

     UPDATE public.bookings
       SET status = p_to,
           updated_at = now(),
           charge_cents = CASE WHEN p_to = 'completed'
                               THEN COALESCE(p_charge_cents, v_booking.total_cents)
                               ELSE charge_cents END,
           tip_cents = CASE WHEN p_to = 'completed'
                            THEN COALESCE(p_tip_cents, 0)
                            ELSE tip_cents END,
           payment_method = CASE WHEN p_to = 'completed'
                                 THEN NULLIF(btrim(COALESCE(p_payment_method, '')), '')
                                 ELSE payment_method END,
           completed_at = CASE WHEN p_to = 'completed' THEN now() ELSE completed_at END,
           cancelled_by = CASE WHEN p_to = 'cancelled' THEN 'shop' ELSE cancelled_by END,
           cancel_reason = CASE WHEN p_to = 'cancelled'
                                THEN NULLIF(btrim(COALESCE(p_reason, '')), '')
                                ELSE cancel_reason END
       WHERE id = p_booking_id;

     INSERT INTO public.booking_status_history (
       shop_id, booking_id, from_status, to_status,
       changed_by_kind, changed_by_user_id, note
     ) VALUES (
       v_booking.shop_id, p_booking_id, v_booking.status, p_to, 'shop_user',
       auth.uid(), NULLIF(btrim(COALESCE(p_reason, '')), '')
     );

     RETURN jsonb_build_object('booking', public.booking_view_json(p_booking_id));
   END;
   $$`,

  /* Owner/admin reassignment. Mirrors rescheduleBooking with
   * enforcePolicy: false (shop-open + no-overlap, no online notice limits),
   * and is the only way a booking can change barber or time once created. */
  `CREATE OR REPLACE FUNCTION public.shop_reschedule_booking(
     p_booking_id uuid, p_starts_at timestamptz, p_staff_id uuid
   )
   RETURNS jsonb
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = public, pg_temp
   AS $$
   DECLARE
     v_booking public.bookings;
     v_shop public.shops;
     v_settings public.shop_settings;
     v_service public.services;
     v_target_staff uuid;
     v_start timestamptz;
     v_ends timestamptz;
     v_occ timestamptz;
     v_tz text;
     v_local timestamp;
     v_end_local timestamp;
     v_date date;
     v_weekday int;
     v_start_min int;
     v_end_min int;
     v_ok boolean;
     v_kind text;
     v_number integer;
     v_new_token text;
   BEGIN
     SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Booking not found.'));
     END IF;

     /* Owners of the booking's shop and platform admins only. Staff get the
      * same not-found response so other bookings are never confirmed. */
     IF NOT public.static_is_admin()
        AND NOT public.static_is_owner(v_booking.shop_id) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Booking not found.'));
     END IF;

     SELECT * INTO v_shop FROM public.shops WHERE id = v_booking.shop_id;
     SELECT * INTO v_settings FROM public.shop_settings
       WHERE shop_id = v_booking.shop_id;
     IF v_shop.id IS NULL OR v_settings.shop_id IS NULL THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'not_found', 'message', 'Booking not found.'));
     END IF;

     IF v_booking.status NOT IN ('pending', 'confirmed', 'arrived') THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'invalid_transition',
         'message', format(
           'A %s booking can no longer be reassigned.',
           replace(v_booking.status::text, '_', ' '))));
     END IF;

     SELECT * INTO v_service FROM public.services
       WHERE id = v_booking.service_id
         AND shop_id = v_booking.shop_id AND is_active;
     IF NOT FOUND THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable',
         'message', 'This service is no longer bookable.'));
     END IF;

     v_target_staff := COALESCE(p_staff_id, v_booking.staff_id);
     IF NOT EXISTS (
       SELECT 1 FROM public.staff st
       WHERE st.id = v_target_staff
         AND st.shop_id = v_booking.shop_id
         AND st.is_active
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable',
         'message', 'That barber is not available at this shop.'));
     END IF;
     IF NOT EXISTS (
       SELECT 1 FROM public.staff_services ss
       WHERE ss.shop_id = v_booking.shop_id
         AND ss.staff_id = v_target_staff
         AND ss.service_id = v_service.id
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable',
         'message', 'That barber does not offer this service.'));
     END IF;

     v_start := p_starts_at;
     v_ends := v_start + make_interval(mins => v_service.duration_minutes);
     v_occ := v_ends + make_interval(mins => v_settings.buffer_minutes);
     v_tz := v_shop.timezone;
     v_local := v_start AT TIME ZONE v_tz;
     v_end_local := v_ends AT TIME ZONE v_tz;
     v_date := v_local::date;

     IF EXISTS (
       SELECT 1 FROM public.shop_closures c
       WHERE c.shop_id = v_booking.shop_id
         AND c.starts_on <= v_date AND c.ends_on >= v_date
         AND (c.staff_id IS NULL OR c.staff_id = v_target_staff)
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable', 'message', 'The shop is closed at that time.'));
     END IF;

     v_weekday := extract(isodow FROM v_local)::int;
     v_start_min := extract(hour FROM v_local)::int * 60 + extract(minute FROM v_local)::int;
     IF v_end_local::date = v_date THEN
       v_end_min := extract(hour FROM v_end_local)::int * 60 + extract(minute FROM v_end_local)::int;
     ELSIF v_end_local::time = '00:00:00' THEN
       v_end_min := 1440;
     ELSE
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable', 'message', 'That time runs past closing.'));
     END IF;

     WITH shop_w AS (
       SELECT start_minute, end_minute FROM public.working_hours
       WHERE shop_id = v_booking.shop_id AND staff_id IS NULL AND weekday = v_weekday
     ), own_w AS (
       SELECT start_minute, end_minute FROM public.working_hours
       WHERE shop_id = v_booking.shop_id AND staff_id = v_target_staff AND weekday = v_weekday
     ), any_own AS (
       SELECT EXISTS (
         SELECT 1 FROM public.working_hours
         WHERE shop_id = v_booking.shop_id AND staff_id = v_target_staff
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
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable', 'message', 'That time is outside opening hours.'));
     END IF;

     IF EXISTS (
       SELECT 1 FROM public.time_blocks tb
       WHERE tb.shop_id = v_booking.shop_id AND tb.staff_id = v_target_staff
         AND tb.starts_at < v_occ AND tb.ends_at > v_start
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable',
         'message', 'That barber has a break or errand blocked at that time.'));
     END IF;

     IF EXISTS (
       SELECT 1 FROM public.bookings b
       WHERE b.shop_id = v_booking.shop_id AND b.staff_id = v_target_staff
         AND b.status IN ('pending', 'confirmed', 'arrived', 'in_progress')
         AND b.starts_at < v_occ AND b.occupies_until > v_start
         AND b.id <> v_booking.id
     ) THEN
       RETURN jsonb_build_object('error', jsonb_build_object(
         'code', 'slot_unavailable',
         'message', 'That barber already has a booking then. Pick another time.'));
     END IF;

     /* Tokens are numbered per shop-local day. Moving to another day must
      * mint a new token there or the target day lists two "A-001"s. */
     IF (v_start AT TIME ZONE v_tz)::date
        <> (v_booking.starts_at AT TIME ZONE v_tz)::date THEN
       v_kind := CASE
         WHEN v_booking.queue_token LIKE 'W-%' THEN 'walkin'
         WHEN v_booking.queue_token LIKE 'A-%' THEN 'appointment'
         WHEN v_booking.source = 'walk_in' AND v_booking.status = 'arrived' THEN 'walkin'
         ELSE 'appointment'
       END;
       INSERT INTO public.shop_queue_counters AS c (shop_id, day, kind, last_number)
       VALUES (v_booking.shop_id, (v_start AT TIME ZONE v_tz)::date, v_kind, 1)
       ON CONFLICT (shop_id, day, kind)
       DO UPDATE SET last_number = c.last_number + 1
       RETURNING last_number INTO v_number;
       v_new_token := (CASE WHEN v_kind = 'walkin' THEN 'W-' ELSE 'A-' END)
         || lpad(v_number::text, 3, '0');
     END IF;

     BEGIN
       UPDATE public.bookings
         SET staff_id = v_target_staff,
             starts_at = v_start,
             ends_at = v_ends,
             occupies_until = v_occ,
             queue_token = COALESCE(v_new_token, queue_token),
             updated_at = now()
         WHERE id = v_booking.id;
     EXCEPTION
       WHEN exclusion_violation THEN
         RETURN jsonb_build_object('error', jsonb_build_object(
           'code', 'slot_unavailable',
           'message', 'That time was just taken. Please pick another slot.'));
     END;

     INSERT INTO public.booking_status_history (
       shop_id, booking_id, from_status, to_status,
       changed_by_kind, changed_by_user_id, note
     ) VALUES (
       v_booking.shop_id, v_booking.id, v_booking.status, v_booking.status,
       'shop_user', auth.uid(),
       format(
         'Rescheduled from %s to %s',
         to_char(v_booking.starts_at AT TIME ZONE v_tz, 'Dy DD Mon HH24:MI'),
         to_char(v_start AT TIME ZONE v_tz, 'Dy DD Mon HH24:MI'))
     );

     RETURN jsonb_build_object('booking', public.booking_view_json(v_booking.id));
   END;
   $$`,

  `REVOKE ALL ON FUNCTION public.static_is_admin() FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.static_is_member(uuid) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.static_is_owner(uuid) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.static_staff_id(uuid) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.static_is_admin() TO authenticated;
   GRANT EXECUTE ON FUNCTION public.static_is_member(uuid) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.static_is_owner(uuid) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.static_staff_id(uuid) TO authenticated;
   REVOKE ALL ON FUNCTION public.admin_create_shop(text, text, text, text, text, text, text, text, integer) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.self_create_shop(text, text, text) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.shop_create_booking(uuid, uuid, uuid, timestamptz, text, text, text, boolean) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.shop_update_booking_status(uuid, public.booking_status, text, integer, integer, text) FROM PUBLIC, anon;
   REVOKE ALL ON FUNCTION public.shop_reschedule_booking(uuid, timestamptz, uuid) FROM PUBLIC, anon;
   GRANT EXECUTE ON FUNCTION public.admin_create_shop(text, text, text, text, text, text, text, text, integer) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.self_create_shop(text, text, text) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.shop_create_booking(uuid, uuid, uuid, timestamptz, text, text, text, boolean) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.shop_update_booking_status(uuid, public.booking_status, text, integer, integer, text) TO authenticated;
   GRANT EXECUTE ON FUNCTION public.shop_reschedule_booking(uuid, timestamptz, uuid) TO authenticated`,

  /* ---------------------------------------------------------------- */
  /* Function privileges                                               */
  /* ---------------------------------------------------------------- */
  `REVOKE ALL ON FUNCTION public.booking_view_json(uuid) FROM PUBLIC, anon, authenticated;
   REVOKE ALL ON FUNCTION public.slot_check(uuid, uuid, uuid, timestamptz, uuid) FROM PUBLIC, anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.public_busy_ranges(uuid, timestamptz, timestamptz) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.create_public_booking(text, uuid, uuid, timestamptz, text, text, text, text, text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.get_booking_by_token(text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.cancel_booking_by_token(text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.reschedule_booking_by_token(text, timestamptz) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.lookup_public_booking(text, text, text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.public_shop_queue(text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.create_public_walkin(text, uuid, uuid, text, text, text, text) TO anon, authenticated;
   GRANT EXECUTE ON FUNCTION public.public_walkin_status(text) TO anon, authenticated;`,

  /* ---------------------------------------------------------------- */
  /* Shop photos: public bucket, written only by platform admins       */
  /* ---------------------------------------------------------------- */
  `INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
   VALUES (
     'shop-photos', 'shop-photos', true, 5242880,
     ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
   )
   ON CONFLICT (id) DO UPDATE
     SET public = EXCLUDED.public,
         file_size_limit = EXCLUDED.file_size_limit,
         allowed_mime_types = EXCLUDED.allowed_mime_types`,

  `DROP POLICY IF EXISTS shop_photos_public_read ON storage.objects;
   CREATE POLICY shop_photos_public_read ON storage.objects
     FOR SELECT USING (bucket_id = 'shop-photos')`,

  `DROP POLICY IF EXISTS shop_photos_admin_insert ON storage.objects;
   CREATE POLICY shop_photos_admin_insert ON storage.objects
     FOR INSERT TO authenticated
     WITH CHECK (bucket_id = 'shop-photos' AND public.static_is_admin())`,

  `DROP POLICY IF EXISTS shop_photos_admin_update ON storage.objects;
   CREATE POLICY shop_photos_admin_update ON storage.objects
     FOR UPDATE TO authenticated
     USING (bucket_id = 'shop-photos' AND public.static_is_admin())
     WITH CHECK (bucket_id = 'shop-photos' AND public.static_is_admin())`,

  `DROP POLICY IF EXISTS shop_photos_admin_delete ON storage.objects;
   CREATE POLICY shop_photos_admin_delete ON storage.objects
     FOR DELETE TO authenticated
     USING (bucket_id = 'shop-photos' AND public.static_is_admin())`,

  /* ---------------------------------------------------------------- */
  /* Live queue broadcasts (Supabase Realtime, private broadcast)       */
  /* ---------------------------------------------------------------- */
  /* Every queue-relevant write sends a tiny event on this shop's own
   * private channel. The payload only carries the shop id and a timestamp;
   * customers still fetch what they see through the public queue RPCs. */
  `CREATE OR REPLACE FUNCTION public.queue_broadcast()
   RETURNS trigger
   LANGUAGE plpgsql SECURITY DEFINER
   SET search_path = ''
   AS $$
   DECLARE
     v_shop uuid;
   BEGIN
     IF TG_TABLE_NAME = 'shops' THEN
       v_shop := COALESCE(NEW.id, OLD.id);
     ELSE
       v_shop := COALESCE(NEW.shop_id, OLD.shop_id);
     END IF;
     IF v_shop IS NULL THEN
       RETURN NULL;
     END IF;
     PERFORM realtime.send(
       jsonb_build_object('shopId', v_shop, 'updatedAt', clock_timestamp()),
       'queue-updated',
       'queue:' || v_shop::text,
       true
     );
     PERFORM realtime.send(
       jsonb_build_object('shopId', v_shop, 'updatedAt', clock_timestamp()),
       'queue-updated',
       'queue:platform',
       true
     );
     RETURN NULL;
   END;
   $$`,

  /* Installed only where Supabase Realtime exists, so the disposable local
   * stacks keep working without a realtime schema. */
  `DO $queue_broadcast_install$
   BEGIN
     IF NOT EXISTS (
       SELECT 1
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'realtime' AND p.proname = 'send'
     ) THEN
       RAISE NOTICE 'realtime.send not found; live queue broadcasts skipped';
       RETURN;
     END IF;

     DROP TRIGGER IF EXISTS bookings_queue_broadcast ON public.bookings;
     CREATE TRIGGER bookings_queue_broadcast
       AFTER INSERT OR DELETE ON public.bookings
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS bookings_queue_broadcast_change ON public.bookings;
     CREATE TRIGGER bookings_queue_broadcast_change
       AFTER UPDATE OF status, staff_id, starts_at ON public.bookings
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS staff_queue_broadcast ON public.staff;
     CREATE TRIGGER staff_queue_broadcast
       AFTER INSERT OR DELETE ON public.staff
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS staff_queue_broadcast_change ON public.staff;
     CREATE TRIGGER staff_queue_broadcast_change
       AFTER UPDATE OF display_name, is_active, sort_order ON public.staff
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS shop_settings_queue_broadcast ON public.shop_settings;
     CREATE TRIGGER shop_settings_queue_broadcast
       AFTER UPDATE OF allow_walk_ins ON public.shop_settings
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS shops_queue_broadcast ON public.shops;
     CREATE TRIGGER shops_queue_broadcast
       AFTER UPDATE OF status ON public.shops
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     DROP TRIGGER IF EXISTS shops_queue_broadcast_lifecycle ON public.shops;
     CREATE TRIGGER shops_queue_broadcast_lifecycle
       AFTER INSERT OR DELETE ON public.shops
       FOR EACH ROW EXECUTE FUNCTION public.queue_broadcast();

     /* Customers may listen to shop queue topics only. The platform topic is
      * readable by platform admins alone, and clients cannot publish. */
     IF to_regclass('realtime.messages') IS NOT NULL THEN
       DROP POLICY IF EXISTS queue_broadcast_read ON realtime.messages;
       CREATE POLICY queue_broadcast_read ON realtime.messages
         FOR SELECT TO anon, authenticated
         USING (
           realtime.messages.extension = 'broadcast'
           AND (
             (realtime.topic() LIKE 'queue:%' AND realtime.topic() <> 'queue:platform')
             OR (realtime.topic() = 'queue:platform' AND public.static_is_admin())
           )
         );
     END IF;
   END;
   $queue_broadcast_install$`,

  `REVOKE ALL ON FUNCTION public.queue_broadcast() FROM PUBLIC, anon, authenticated`,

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
