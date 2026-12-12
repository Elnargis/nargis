-- Keep existing OR semantics; split administrator writes from reads.
-- Before applying, verify the original policy roles and commands.
set local search_path=public,pg_catalog;
do $merge$
declare t text; public_policy text; privileged_policy text; old_cmd text;
 pub_qual text; priv_qual text; priv_check text; pub_roles name[]; priv_roles name[];
begin
 for t,public_policy,privileged_policy,old_cmd in values
 ('ad_campaigns_v1','ad_campaign_public_v1','ad_campaign_admin_v1','ALL'),
 ('ad_creatives_v1','ad_creative_public_v1','ad_creative_admin_v1','ALL'),
 ('listing_photos_v5','listing_photo_public_v5','listing_photo_owner_read_v5','SELECT')
 loop
  select qual,roles into strict pub_qual,pub_roles from pg_policies where schemaname='public' and tablename=t and policyname=public_policy and cmd='SELECT' and permissive='PERMISSIVE' and with_check is null;
  select qual,with_check,roles into strict priv_qual,priv_check,priv_roles from pg_policies where schemaname='public' and tablename=t and policyname=privileged_policy and cmd=old_cmd and permissive='PERMISSIVE';
  if pub_qual is null or priv_qual is null or pub_roles<>array['anon','authenticated']::name[] or priv_roles<>array['authenticated']::name[] or (old_cmd='ALL' and priv_check is null) then raise exception 'unexpected policy configuration %',t;end if;
  execute format('alter policy %I on public.%I to anon',public_policy,t);
  execute format('drop policy %I on public.%I',privileged_policy,t);
  execute format('create policy %I on public.%I for select to authenticated using ((%s) or (%s))',t||'_read_authenticated_v3',t,pub_qual,priv_qual);
  if old_cmd='ALL' then
   execute format('create policy %I on public.%I for insert to authenticated with check (%s)',t||'_admin_insert_v3',t,priv_check);
   execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',t||'_admin_update_v3',t,priv_qual,priv_check);
   execute format('create policy %I on public.%I for delete to authenticated using (%s)',t||'_admin_delete_v3',t,priv_qual);
  end if;
 end loop;
end $merge$;
