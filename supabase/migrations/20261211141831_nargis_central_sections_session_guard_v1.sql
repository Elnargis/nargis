-- Apply the same active-session guard used by the existing authenticated data tables.
do $$
declare
  target text;
begin
  foreach target in array array['app_sections','business_directory_sections','app_section_audit'] loop
    execute format('drop policy if exists nargis_active_session_guard on public.%I',target);
    execute format(
      'create policy nargis_active_session_guard on public.%I as restrictive for all to authenticated using (nargis_private.is_account_access_allowed((select auth.uid()), (nullif((auth.jwt()->>''session_id''),''''))::uuid)) with check (nargis_private.is_account_access_allowed((select auth.uid()), (nullif((auth.jwt()->>''session_id''),''''))::uuid))',
      target
    );
  end loop;
end $$;
