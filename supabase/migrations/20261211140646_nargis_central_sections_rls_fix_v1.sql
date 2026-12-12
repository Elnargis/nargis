-- Remove recursive owner RLS and expose owner-scoped membership lookup through a guarded RPC.
drop policy if exists business_directory_sections_owner_read on public.business_directory_sections;

create or replace function public.get_business_directory_sections(p_business_id uuid)
returns table(section_id text)
language plpgsql
security definer
set search_path=''
as $$
begin
  if auth.uid() is null or p_business_id is null then
    raise exception 'authentication required' using errcode='42501';
  end if;
  if not exists(
    select 1 from public.businesses b
    where b.id=p_business_id
      and (b.owner_id=(select auth.uid())
        or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())))
  ) then
    raise exception 'business access denied' using errcode='42501';
  end if;
  return query
    select m.section_id from public.business_directory_sections m
    where m.business_id=p_business_id order by m.section_id;
end
$$;
revoke all on function public.get_business_directory_sections(uuid) from public,anon;
grant execute on function public.get_business_directory_sections(uuid) to authenticated;
