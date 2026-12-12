-- Separate public and authenticated policies so anon queries never inspect admin_members.
drop policy if exists app_sections_read_enabled_or_admin on public.app_sections;
drop policy if exists app_sections_read_enabled_anon on public.app_sections;
drop policy if exists app_sections_read_enabled_or_admin_auth on public.app_sections;
create policy app_sections_read_enabled_anon on public.app_sections
for select to anon using (is_enabled);
create policy app_sections_read_enabled_or_admin_auth on public.app_sections
for select to authenticated
using (
  is_enabled
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);

drop policy if exists categories_read on public.categories;
drop policy if exists categories_read_enabled_anon on public.categories;
drop policy if exists categories_read_enabled_or_admin_auth on public.categories;
create policy categories_read_enabled_anon on public.categories
for select to anon
using (exists(select 1 from public.app_sections s where s.id=categories.id and s.is_enabled));
create policy categories_read_enabled_or_admin_auth on public.categories
for select to authenticated
using (
  exists(select 1 from public.app_sections s where s.id=categories.id and s.is_enabled)
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);

drop policy if exists subcategories_read on public.business_subcategories;
drop policy if exists subcategories_read_enabled_anon on public.business_subcategories;
drop policy if exists subcategories_read_enabled_or_admin_auth on public.business_subcategories;
create policy subcategories_read_enabled_anon on public.business_subcategories
for select to anon
using (exists(select 1 from public.app_sections s where s.id=business_subcategories.category_id and s.is_enabled));
create policy subcategories_read_enabled_or_admin_auth on public.business_subcategories
for select to authenticated
using (
  exists(select 1 from public.app_sections s where s.id=business_subcategories.category_id and s.is_enabled)
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);
