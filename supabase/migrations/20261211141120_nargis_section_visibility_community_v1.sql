-- Extend central section visibility to community feeds and direct offer access.
create or replace function nargis_private.community_section_is_enabled(p_kind text)
returns boolean
language sql
stable
security definer
set search_path=''
as $$
  select exists(
    select 1 from public.app_sections s
    where s.id = case p_kind
      when 'request' then 'requests'
      when 'urgent_service' then 'requests'
      when 'news' then 'news'
      when 'lost' then 'lost'
      when 'found' then 'lost'
      when 'used' then 'used'
      when 'job' then 'jobs'
      when 'initiative' then 'community'
      else null
    end
    and s.is_enabled
  );
$$;
revoke all on function nargis_private.community_section_is_enabled(text) from public,anon,authenticated;

drop policy if exists community_public on public.community_posts;
create policy community_public on public.community_posts
for select to anon, authenticated
using (
  status='approved' and not closed and expires_at>now()
  and (contact_phone is null or contact_consent)
  and nargis_private.community_section_is_enabled(kind)
);

drop policy if exists nargis_deep_select_auth on public.community_posts;
create policy nargis_deep_select_auth on public.community_posts
for select to authenticated
using (
  exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
  or author_id=(select auth.uid())
  or (
    status='approved' and not closed and expires_at>now()
    and (contact_phone is null or contact_consent)
    and nargis_private.community_section_is_enabled(kind)
  )
);

drop policy if exists community_owner_insert on public.community_posts;
create policy community_owner_insert on public.community_posts
for insert to authenticated
with check (
  author_id=(select auth.uid())
  and status='approved' and not closed and expires_at>now()
  and nargis_private.community_section_is_enabled(kind)
);

drop policy if exists offers_public on public.offers;
create policy offers_public on public.offers
for select to anon, authenticated
using (
  status='approved' and starts_at<=now() and ends_at>now()
  and exists(select 1 from public.app_sections s where s.id='offers' and s.is_enabled)
  and exists(select 1 from public.businesses b
    join public.business_directory_sections m on m.business_id=b.id
    join public.app_sections s on s.id=m.section_id and s.is_enabled
    where b.id=business_id and b.status='approved' and b.admin_deleted_at is null
      and not b.paused and (not b.admin_paused or (b.admin_paused_until is not null and b.admin_paused_until<=now())))
);
