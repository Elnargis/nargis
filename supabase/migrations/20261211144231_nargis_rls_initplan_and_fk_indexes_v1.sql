-- Keep the active-session authorization predicate intact while evaluating it once per statement.
-- The scalar subquery lets PostgreSQL use an initPlan instead of re-running the
-- SECURITY DEFINER lookup for every candidate row.
DO $migration$
DECLARE
  p record;
  predicate text := '(select nargis_private.is_account_access_allowed((select auth.uid()), (select nullif(auth.jwt() ->> ''session_id'', '''')::uuid)))';
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND policyname = 'nargis_active_session_guard'
      AND (qual IS NOT NULL OR with_check IS NOT NULL)
  LOOP
    EXECUTE format(
      'ALTER POLICY %I ON %I.%I USING (%s) WITH CHECK (%s)',
      p.policyname, p.schemaname, p.tablename, predicate, predicate
    );
  END LOOP;
END
$migration$;

-- Cover foreign-key lookups explicitly flagged by the database advisor.
CREATE INDEX IF NOT EXISTS admin_auth_control_audit_actor_id_perf_idx
  ON nargis_private.admin_auth_control_audit (actor_id);
CREATE INDEX IF NOT EXISTS app_section_audit_actor_id_perf_idx
  ON public.app_section_audit (actor_id);
CREATE INDEX IF NOT EXISTS app_sections_updated_by_perf_idx
  ON public.app_sections (updated_by);
CREATE INDEX IF NOT EXISTS businesses_admin_deleted_by_perf_idx
  ON public.businesses (admin_deleted_by);
