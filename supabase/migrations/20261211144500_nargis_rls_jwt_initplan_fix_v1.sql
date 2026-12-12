-- Ensure both auth helpers are evaluated as statement-level initPlans.
DO $migration$
DECLARE
  p record;
  predicate text := '(select nargis_private.is_account_access_allowed((select auth.uid()), (select nullif((select auth.jwt()) ->> ''session_id'', '''')::uuid)))';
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
