-- ---------------------------------------------------------------------------
-- email_outbox: service-role grants
--
-- 0004 created the table through the pooler, which does not inherit the
-- project's default privileges for service_role. Without this, the Edge
-- Function's PostgREST calls see zero rows. anon/authenticated stay denied.
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.email_outbox TO service_role';
  END IF;
END
$$;
