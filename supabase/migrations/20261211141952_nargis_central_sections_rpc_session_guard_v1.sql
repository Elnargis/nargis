-- SECURITY DEFINER RPCs must enforce the same active-session rule as table RLS.
create or replace function public.save_business_directory_sections(
  p_business_id uuid,
  p_section_ids text[]
) returns integer
language plpgsql
security definer
set search_path=''
as $$
declare selected_count integer; inserted_count integer;
begin
  if auth.uid() is null or not nargis_private.is_account_access_allowed((select auth.uid()),(nullif((auth.jwt()->>'session_id'),'')::uuid)) then
    raise exception 'active session required' using errcode='42501';
  end if;
  if p_business_id is null or p_section_ids is null or cardinality(p_section_ids)<1 or cardinality(p_section_ids)>5 or array_position(p_section_ids,null) is not null then
    raise exception 'invalid directory selection' using errcode='22023';
  end if;
  if not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_id=(select auth.uid()) and b.status in ('pending','approved','rejected')) then
    raise exception 'business not owned or unavailable' using errcode='42501';
  end if;
  select count(distinct x) into selected_count from unnest(p_section_ids) x;
  if selected_count<>cardinality(p_section_ids) then raise exception 'duplicate directory selection' using errcode='22023'; end if;
  if exists(select 1 from unnest(p_section_ids) x where not exists(select 1 from public.app_sections s where s.id=x and s.is_enabled)) then
    raise exception 'directory is unavailable' using errcode='23514';
  end if;
  delete from public.business_directory_sections m where m.business_id=p_business_id and exists(select 1 from public.app_sections s where s.id=m.section_id and s.is_enabled);
  insert into public.business_directory_sections(business_id,section_id) select p_business_id,x from unnest(p_section_ids) x on conflict do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end
$$;

create or replace function public.get_business_directory_sections(p_business_id uuid)
returns table(section_id text)
language plpgsql
security definer
set search_path=''
as $$
begin
  if auth.uid() is null or not nargis_private.is_account_access_allowed((select auth.uid()),(nullif((auth.jwt()->>'session_id'),'')::uuid)) then
    raise exception 'active session required' using errcode='42501';
  end if;
  if p_business_id is null then raise exception 'business id required' using errcode='22023'; end if;
  if not exists(select 1 from public.businesses b where b.id=p_business_id and (b.owner_id=(select auth.uid()) or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())))) then
    raise exception 'business access denied' using errcode='42501';
  end if;
  return query select m.section_id from public.business_directory_sections m where m.business_id=p_business_id order by m.section_id;
end
$$;

create or replace function public.admin_set_app_section_visibility(
  p_section_id text,p_enabled boolean,p_expected_revision bigint
) returns table(id text,name text,is_enabled boolean,revision bigint,updated_at timestamptz)
language plpgsql
security definer
set search_path=''
as $$
declare current_row public.app_sections%rowtype;
begin
  if auth.uid() is null or not nargis_private.is_account_access_allowed((select auth.uid()),(nullif((auth.jwt()->>'session_id'),'')::uuid)) then
    raise exception 'active session required' using errcode='42501';
  end if;
  if p_section_id is null or p_enabled is null or p_expected_revision is null then raise exception 'invalid section change' using errcode='22023'; end if;
  if not exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())) then raise exception 'admin access required' using errcode='42501'; end if;
  select * into current_row from public.app_sections s where s.id=p_section_id for update;
  if not found then raise exception 'section not found' using errcode='P0002'; end if;
  if current_row.revision<>p_expected_revision then raise exception 'section changed; refresh and retry' using errcode='40001'; end if;
  if current_row.is_enabled is distinct from p_enabled then
    update public.app_sections s set is_enabled=p_enabled,revision=s.revision+1,updated_at=now(),updated_by=(select auth.uid()) where s.id=p_section_id returning * into current_row;
    insert into public.app_section_audit(section_id,actor_id,previous_enabled,new_enabled,previous_revision,new_revision)
    values(p_section_id,(select auth.uid()),not p_enabled,p_enabled,p_expected_revision,current_row.revision);
  end if;
  return query select current_row.id,current_row.name,current_row.is_enabled,current_row.revision,current_row.updated_at;
end
$$;
