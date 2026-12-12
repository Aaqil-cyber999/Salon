-- ---------------------------------------------------------------------------
-- Broadcast notifications (admin -> every push-enabled device)
--
-- `notifications` is the inbox the header bell reads. It is public to read so
-- the bell works on anonymous pages, but only platform admins can insert (via
-- the admin_create_notification RPC) and only the service role can update or
-- delete.
--
-- `notification_deliveries` records one row per notification + push endpoint so
-- a retry (immediate send followed by the 5-minute cron drain) cannot deliver
-- the same message twice.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  url text NOT NULL DEFAULT '/' CHECK (char_length(url) BETWEEN 1 AND 300),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  pushed_at timestamp with time zone
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS notifications_created_idx
  ON public.notifications (created_at DESC);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  sent_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT notification_deliveries_notification_endpoint_unique
    UNIQUE (notification_id, endpoint)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS notification_deliveries_notification_idx
  ON public.notification_deliveries (notification_id);
--> statement-breakpoint

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'GRANT SELECT ON TABLE public.notifications TO anon';
    EXECUTE 'GRANT ALL ON TABLE public.notification_deliveries TO service_role';
    EXECUTE 'REVOKE ALL ON TABLE public.notification_deliveries FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT SELECT ON TABLE public.notifications TO authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.notification_deliveries FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL ON TABLE public.notifications TO service_role';
  END IF;
END
$$;
--> statement-breakpoint

DROP POLICY IF EXISTS notifications_public_read ON public.notifications;
CREATE POLICY notifications_public_read ON public.notifications
  FOR SELECT TO anon, authenticated
  USING (true);
--> statement-breakpoint

-- No INSERT/UPDATE/DELETE policy: only the service role (Edge Function) and
-- the SECURITY DEFINER RPC below can write.
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.admin_create_notification(
  p_title text,
  p_body text,
  p_url text DEFAULT '/'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_url text := btrim(coalesce(p_url, ''));
BEGIN
  IF NOT public.static_is_admin() THEN
    RAISE EXCEPTION 'Only platform admins can send notifications.'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_title) < 1 OR char_length(v_title) > 120 THEN
    RAISE EXCEPTION 'Notification title must be 1-120 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF char_length(v_body) < 1 OR char_length(v_body) > 500 THEN
    RAISE EXCEPTION 'Notification message must be 1-500 characters.'
      USING ERRCODE = '22023';
  END IF;

  IF v_url = '' THEN
    v_url := '/';
  END IF;

  IF char_length(v_url) > 300 OR v_url !~ '^(/|https://)' THEN
    RAISE EXCEPTION 'Notification link must start with / or https://.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.notifications (title, body, url, created_by)
  VALUES (v_title, v_body, v_url, auth.uid())
  RETURNING id INTO v_id;

  RETURN v_id;
END
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION public.admin_create_notification(text, text, text) FROM PUBLIC;
--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.admin_create_notification(text, text, text) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.admin_create_notification(text, text, text) TO authenticated';
  END IF;
END
$$;
