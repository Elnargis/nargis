drop policy home_ads_admin on public.home_ad_slots;
drop policy home_ads_published on public.home_ad_slots;
create policy home_ads_published on public.home_ad_slots for select to anon using (enabled and starts_at<=now() and ends_at>now());
create policy home_ads_authenticated_read on public.home_ad_slots for select to authenticated using ((enabled and starts_at<=now() and ends_at>now()) or (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))));
create policy home_ads_admin_insert on public.home_ad_slots for insert to authenticated with check (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy home_ads_admin_update on public.home_ad_slots for update to authenticated using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy home_ads_admin_delete on public.home_ad_slots for delete to authenticated using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));