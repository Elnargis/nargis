-- NARGIS Central Section Visibility & Multi-Directory v1
-- Staging-only migration. Hides directories without deleting business records or assignments.
insert into public.categories(id,name,business_enabled)
values
 ('games','الألعاب',true),
 ('car_services','خدمات السيارات',true)
on conflict (id) do update set name=excluded.name, business_enabled=true;

create table if not exists public.app_sections (
  id text primary key references public.categories(id) on update cascade on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '',
  sort_order integer not null default 100,
  is_enabled boolean not null default true,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.app_sections enable row level security;
revoke all on public.app_sections from public, anon, authenticated;
grant select on public.app_sections to anon, authenticated;

insert into public.app_sections(id,name,description,sort_order,is_enabled)
values
 ('shops','المحلات','دليل المحلات والمتاجر',10,true),
 ('food','الأكل البيتي','دليل الأكل البيتي والمطابخ',20,true),
 ('offers','العروض','العروض المنشورة',30,true),
 ('services','الصنايعية والخدمات','دليل الحرف والخدمات المنزلية',40,true),
 ('homebiz','المشروعات المنزلية','دليل المشروعات المنزلية',50,true),
 ('requests','مين عنده؟','طلبات واحتياجات السكان',60,true),
 ('delivery','التوصيل','خدمات التوصيل',70,true),
 ('used','سوق المستعمل','البيع والشراء المستعمل',80,true),
 ('news','أخبار المنطقة','أخبار وتنبيهات المنطقة',90,true),
 ('lost','المفقودات','المفقودات والمعثورات',100,true),
 ('jobs','الوظائف','فرص العمل والتوظيف',110,true),
 ('property','العقارات','دليل العقارات',120,true),
 ('health','الأطباء','دليل الأطباء والخدمات الصحية',130,true),
 ('education','التعليم','دليل التعليم والحضانات',140,true),
 ('community','مبادرات الجيران','المبادرات المجتمعية',150,true),
 ('games','الألعاب','دليل محلات الألعاب وأماكن الترفيه والأنشطة',160,true),
 ('car_services','خدمات السيارات','دليل صيانة السيارات ومقدمي خدماتها',170,true)
on conflict (id) do update set
 name=excluded.name,
 description=excluded.description,
 sort_order=excluded.sort_order;

create table if not exists public.business_directory_sections (
  business_id uuid not null references public.businesses(id) on delete cascade,
  section_id text not null references public.app_sections(id) on update cascade on delete restrict,
  created_at timestamptz not null default now(),
  primary key (business_id, section_id)
);
create index if not exists business_directory_sections_section_idx
  on public.business_directory_sections(section_id,business_id);
alter table public.business_directory_sections enable row level security;
revoke all on public.business_directory_sections from public, anon, authenticated;
grant select on public.business_directory_sections to anon, authenticated;

insert into public.business_directory_sections(business_id,section_id)
select b.id,b.category_id
from public.businesses b
join public.app_sections s on s.id=b.category_id
on conflict do nothing;

create table if not exists public.app_section_audit (
  id bigint generated always as identity primary key,
  section_id text not null references public.app_sections(id) on update cascade on delete restrict,
  actor_id uuid not null references auth.users(id),
  previous_enabled boolean not null,
  new_enabled boolean not null,
  previous_revision bigint not null,
  new_revision bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists app_section_audit_section_created_idx
  on public.app_section_audit(section_id,created_at desc,id desc);
alter table public.app_section_audit enable row level security;
revoke all on public.app_section_audit from public, anon, authenticated;
grant select on public.app_section_audit to authenticated;

drop policy if exists app_sections_read_enabled_or_admin on public.app_sections;
create policy app_sections_read_enabled_or_admin on public.app_sections
for select to anon, authenticated
using (
  is_enabled
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);

drop policy if exists app_section_audit_admin_read on public.app_section_audit;
create policy app_section_audit_admin_read on public.app_section_audit
for select to authenticated
using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));

drop policy if exists business_directory_sections_public_read on public.business_directory_sections;
create policy business_directory_sections_public_read on public.business_directory_sections
for select to anon, authenticated
using (
  exists(select 1 from public.app_sections s where s.id=section_id and s.is_enabled)
);
drop policy if exists business_directory_sections_owner_read on public.business_directory_sections;
create policy business_directory_sections_owner_read on public.business_directory_sections
for select to authenticated
using (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
drop policy if exists business_directory_sections_admin_read on public.business_directory_sections;
create policy business_directory_sections_admin_read on public.business_directory_sections
for select to authenticated
using (exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));

create or replace function nargis_private.ensure_primary_directory_section()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  insert into public.business_directory_sections(business_id,section_id)
  select new.id,new.category_id
  from public.app_sections s
  where s.id=new.category_id and s.is_enabled
  on conflict do nothing;
  return new;
end
$$;
revoke all on function nargis_private.ensure_primary_directory_section() from public,anon,authenticated;
drop trigger if exists businesses_primary_directory_section on public.businesses;
create trigger businesses_primary_directory_section
after insert or update of category_id on public.businesses
for each row execute function nargis_private.ensure_primary_directory_section();

create or replace function public.save_business_directory_sections(
  p_business_id uuid,
  p_section_ids text[]
) returns integer
language plpgsql
security definer
set search_path=''
as $$
declare
  selected_count integer;
  inserted_count integer;
begin
  if auth.uid() is null or p_business_id is null or p_section_ids is null
     or cardinality(p_section_ids)<1 or cardinality(p_section_ids)>5
     or array_position(p_section_ids,null) is not null then
    raise exception 'invalid directory selection' using errcode='22023';
  end if;
  if not exists(select 1 from public.businesses b
    where b.id=p_business_id and b.owner_id=(select auth.uid())
      and b.status in ('pending','approved','rejected')) then
    raise exception 'business not owned or unavailable' using errcode='42501';
  end if;
  select count(distinct x) into selected_count from unnest(p_section_ids) x;
  if selected_count<>cardinality(p_section_ids) then
    raise exception 'duplicate directory selection' using errcode='22023';
  end if;
  if exists(select 1 from unnest(p_section_ids) x
    where not exists(select 1 from public.app_sections s where s.id=x and s.is_enabled)) then
    raise exception 'directory is unavailable' using errcode='23514';
  end if;
  delete from public.business_directory_sections m
  where m.business_id=p_business_id
    and exists(select 1 from public.app_sections s where s.id=m.section_id and s.is_enabled);
  insert into public.business_directory_sections(business_id,section_id)
  select p_business_id,x from unnest(p_section_ids) x
  on conflict do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end
$$;
revoke all on function public.save_business_directory_sections(uuid,text[]) from public,anon;
grant execute on function public.save_business_directory_sections(uuid,text[]) to authenticated;

create or replace function public.admin_set_app_section_visibility(
  p_section_id text,
  p_enabled boolean,
  p_expected_revision bigint
) returns table(id text,name text,is_enabled boolean,revision bigint,updated_at timestamptz)
language plpgsql
security definer
set search_path=''
as $$
declare
  current_row public.app_sections%rowtype;
begin
  if auth.uid() is null or p_section_id is null or p_enabled is null or p_expected_revision is null then
    raise exception 'invalid section change' using errcode='22023';
  end if;
  if not exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())) then
    raise exception 'admin access required' using errcode='42501';
  end if;
  select * into current_row from public.app_sections s where s.id=p_section_id for update;
  if not found then raise exception 'section not found' using errcode='P0002'; end if;
  if current_row.revision<>p_expected_revision then
    raise exception 'section changed; refresh and retry' using errcode='40001';
  end if;
  if current_row.is_enabled is distinct from p_enabled then
    update public.app_sections s
      set is_enabled=p_enabled,revision=s.revision+1,updated_at=now(),updated_by=(select auth.uid())
      where s.id=p_section_id
      returning * into current_row;
    insert into public.app_section_audit(section_id,actor_id,previous_enabled,new_enabled,previous_revision,new_revision)
    values(p_section_id,(select auth.uid()),not p_enabled,p_enabled,p_expected_revision,current_row.revision);
  end if;
  return query select current_row.id,current_row.name,current_row.is_enabled,current_row.revision,current_row.updated_at;
end
$$;
revoke all on function public.admin_set_app_section_visibility(text,boolean,bigint) from public,anon;
grant execute on function public.admin_set_app_section_visibility(text,boolean,bigint) to authenticated;

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
for select to anon, authenticated
using (
  exists(select 1 from public.app_sections s where s.id=categories.id and s.is_enabled)
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);

drop policy if exists subcategories_read on public.business_subcategories;
create policy subcategories_read on public.business_subcategories
for select to anon, authenticated
using (
  exists(select 1 from public.app_sections s where s.id=business_subcategories.category_id and s.is_enabled)
  or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
);

drop policy if exists businesses_public_read on public.businesses;
create policy businesses_public_read on public.businesses
for select to anon, authenticated
using (
  status='approved' and admin_deleted_at is null and not paused
  and (not admin_paused or (admin_paused_until is not null and admin_paused_until<=now()))
  and exists(select 1 from public.business_directory_sections m
    join public.app_sections s on s.id=m.section_id
    where m.business_id=businesses.id and s.is_enabled)
);

drop policy if exists nargis_deep_select_auth on public.businesses;
create policy nargis_deep_select_auth on public.businesses
for select to authenticated
using (
  exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
  or owner_id=(select auth.uid())
  or (
    status='approved' and admin_deleted_at is null and not paused
    and (not admin_paused or (admin_paused_until is not null and admin_paused_until<=now()))
    and exists(select 1 from public.business_directory_sections m
      join public.app_sections s on s.id=m.section_id
      where m.business_id=businesses.id and s.is_enabled)
  )
);

drop policy if exists catalog_public on public.catalog_items;
create policy catalog_public on public.catalog_items
for select to anon, authenticated
using (
  status='approved' and available
  and exists(select 1 from public.businesses b
    join public.business_directory_sections m on m.business_id=b.id
    join public.app_sections s on s.id=m.section_id and s.is_enabled
    where b.id=business_id and b.status='approved' and b.admin_deleted_at is null
      and not b.paused and (not b.admin_paused or (b.admin_paused_until is not null and b.admin_paused_until<=now())))
);

drop policy if exists offers_public on public.offers;
create policy offers_public on public.offers
for select to anon, authenticated
using (
  status='approved' and starts_at<=now() and ends_at>now()
  and exists(select 1 from public.businesses b
    join public.business_directory_sections m on m.business_id=b.id
    join public.app_sections s on s.id=m.section_id and s.is_enabled
    where b.id=business_id and b.status='approved' and b.admin_deleted_at is null
      and not b.paused and (not b.admin_paused or (b.admin_paused_until is not null and b.admin_paused_until<=now())))
);

-- Seed meaningful specializations for the two new business directories.
insert into public.business_subcategories(category_id,name)
values
 ('games','محلات ألعاب الأطفال'),
 ('games','متاجر ألعاب الفيديو'),
 ('games','أماكن الترفيه والألعاب'),
 ('games','مراكز الأنشطة الترفيهية'),
 ('car_services','مراكز صيانة السيارات'),
 ('car_services','ميكانيكا السيارات'),
 ('car_services','كهرباء السيارات'),
 ('car_services','قطع غيار السيارات'),
 ('car_services','إطارات وبطاريات'),
 ('car_services','غسيل وتلميع السيارات'),
 ('car_services','زينة وإكسسوارات السيارات'),
 ('car_services','فحص السيارات')
on conflict(category_id,name) do nothing;

-- Existing businesses are mapped to their original directory; extra directory memberships remain non-destructive.
