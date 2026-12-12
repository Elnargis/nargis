-- Ensure authenticated public-read policies cannot bypass central section visibility.
drop policy if exists nargis_deep_select_auth on public.catalog_items;
create policy nargis_deep_select_auth on public.catalog_items
for select to authenticated
using (
  exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
  or exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()))
  or (
    status='approved' and available
    and exists(select 1 from public.businesses b
      join public.business_directory_sections m on m.business_id=b.id
      join public.app_sections s on s.id=m.section_id and s.is_enabled
      where b.id=business_id and b.status='approved' and b.admin_deleted_at is null
        and not b.paused and (not b.admin_paused or (b.admin_paused_until is not null and b.admin_paused_until<=now())))
  )
);

drop policy if exists nargis_deep_select_auth on public.offers;
create policy nargis_deep_select_auth on public.offers
for select to authenticated
using (
  exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
  or exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()))
  or (
    status='approved' and starts_at<=now() and ends_at>now()
    and exists(select 1 from public.app_sections s where s.id='offers' and s.is_enabled)
    and exists(select 1 from public.businesses b
      join public.business_directory_sections m on m.business_id=b.id
      join public.app_sections s on s.id=m.section_id and s.is_enabled
      where b.id=business_id and b.status='approved' and b.admin_deleted_at is null
        and not b.paused and (not b.admin_paused or (b.admin_paused_until is not null and b.admin_paused_until<=now())))
  )
);
