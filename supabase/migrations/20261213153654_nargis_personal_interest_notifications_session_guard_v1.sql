-- Close the RLS session-guard gap for the personal-interest inbox table.
-- The table was created after the original public-schema guard sweep.
-- This policy is RESTRICTIVE: it narrows existing permissions and grants no new access.

BEGIN;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'personal_interest_notifications_v1'
      AND c.relkind = 'r'
      AND c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'personal_interest_notifications_v1 must exist with RLS enabled';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'personal_interest_notifications_v1'
      AND policyname = 'nargis_active_session_guard'
      AND permissive <> 'RESTRICTIVE'
  ) THEN
    RAISE EXCEPTION 'Existing personal-interest session guard is not restrictive';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'personal_interest_notifications_v1'
      AND policyname = 'nargis_active_session_guard'
      AND permissive = 'RESTRICTIVE'
      AND cmd = 'ALL'
      AND 'authenticated'::name = ANY(roles)
  ) THEN
    EXECUTE $policy$
      CREATE POLICY nargis_active_session_guard
      ON public.personal_interest_notifications_v1
      AS RESTRICTIVE
      FOR ALL
      TO authenticated
      USING (
        (SELECT nargis_private.is_account_access_allowed(
          (SELECT auth.uid()),
          (SELECT NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid)
        ))
      )
      WITH CHECK (
        (SELECT nargis_private.is_account_access_allowed(
          (SELECT auth.uid()),
          (SELECT NULLIF((SELECT auth.jwt()) ->> 'session_id', '')::uuid)
        ))
      )
    $policy$;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'personal_interest_notifications_v1'
      AND policyname = 'nargis_active_session_guard'
      AND permissive = 'RESTRICTIVE'
      AND cmd = 'ALL'
      AND 'authenticated'::name = ANY(roles)
  ) THEN
    RAISE EXCEPTION 'Personal-interest notifications remain without the restrictive session guard';
  END IF;
END
$migration$;

COMMIT;
