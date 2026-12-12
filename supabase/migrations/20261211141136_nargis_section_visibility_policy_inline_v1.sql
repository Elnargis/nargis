-- Inline the section predicate in RLS so public roles do not need EXECUTE on a private helper.
drop policy if exists community_public on public.community_posts;
create policy community_public on public.community_posts
for select to anon, authenticated
using (
  status='approved' and not closed and expires_at>now()
  and (contact_phone is null or contact_consent)
  and exists(select 1 from public.app_sections s
    where s.id=case community_posts.kind
      when 'request' then 'requests'
      when 'urgent_service' then 'requests'
      when 'news' then 'news'
      when 'lost' then 'lost'
      when 'found' then 'lost'
      when 'used' then 'used'
      when 'job' then 'jobs'
      when 'initiative' then 'community'
      else null
    end and s.is_enabled)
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
    and exists(select 1 from public.app_sections s
      where s.id=case community_posts.kind
        when 'request' then 'requests'
        when 'urgent_service' then 'requests'
        when 'news' then 'news'
        when 'lost' then 'lost'
        when 'found' then 'lost'
        when 'used' then 'used'
        when 'job' then 'jobs'
        when 'initiative' then 'community'
        else null
      end and s.is_enabled)
  )
);

drop policy if exists community_owner_insert on public.community_posts;
create policy community_owner_insert on public.community_posts
for insert to authenticated
with check (
  author_id=(select auth.uid())
  and status='approved' and not closed and expires_at>now()
  and exists(select 1 from public.app_sections s
    where s.id=case community_posts.kind
      when 'request' then 'requests'
      when 'urgent_service' then 'requests'
      when 'news' then 'news'
      when 'lost' then 'lost'
      when 'found' then 'lost'
      when 'used' then 'used'
      when 'job' then 'jobs'
      when 'initiative' then 'community'
      else null
    end and s.is_enabled)
);
drop function if exists nargis_private.community_section_is_enabled(text);
