-- ---------------------------------------------------------------------------
-- Hardening that Drizzle cannot express
--
-- 1. btree_gist lets us combine equality (staff_id) with range overlap.
-- 2. The exclusion constraint is the database-level guarantee that one barber
--    can never have two active bookings whose [starts_at, occupies_until)
--    ranges overlap. Application locks are the fast path; this is the proof.
-- 3. Deny-by-default for Supabase's auto-generated Data API: RLS is enabled on
--    every public table with no policies, and anon/authenticated lose all
--    grants. Even a leaked publishable key reads zero rows.
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (
    "staff_id" WITH =,
    tstzrange("starts_at", "occupies_until", '[)') WITH &&
  )
  WHERE ("status" IN ('pending', 'confirmed', 'arrived', 'in_progress'));
--> statement-breakpoint

DO $$
DECLARE
  tbl record;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl.tablename);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl.tablename);
  END LOOP;
END
$$;
--> statement-breakpoint

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
--> statement-breakpoint

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
--> statement-breakpoint

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
--> statement-breakpoint

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
--> statement-breakpoint

DO $$
DECLARE
  tbl record;
BEGIN
  FOR tbl IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  LOOP
    RAISE EXCEPTION 'Table % still has row level security disabled', tbl.relname;
  END LOOP;
END
$$;
