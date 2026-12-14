-- NARGIS taxonomy v2. Candidate migration. Apply to staging only after CI and owner review.
begin;

-- 1) Add the new primary directory categories; keep existing IDs stable.
insert into public.categories(id,name,business_enabled) values
 ('food','مطاعم وأكل',true),
 ('grocery','سوبر ماركت وأغذية',true),
 ('health','صحة',true),
 ('beauty','تجميل',true),
 ('services','صنايعية',true),
 ('home_services','خدمات منزلية وعامة',true),
 ('car_services','سيارات',true),
 ('education','تعليم',true),
 ('games','رياضة وترفيه',true),
 ('shops','محلات',true),
 ('delivery','توصيل ونقل',true),
 ('homebiz','مشروعات منزلية وشغل يدوي',true),
 ('property','العقارات',true)
on conflict(id) do update set name=excluded.name,business_enabled=true;

insert into public.app_sections(id,name,description,sort_order,is_enabled)
values
 ('grocery','سوبر ماركت وأغذية','السوبر ماركت ومحلات الأغذية والمنتجات الطازجة',15,true),
 ('beauty','تجميل','الكوافير ومراكز التجميل ومستحضرات العناية',35,true),
 ('home_services','خدمات منزلية وعامة','الخدمات المنزلية والعامة والتصوير الفوتوغرافي',55,true)
on conflict(id) do update set name=excluded.name,description=excluded.description,sort_order=excluded.sort_order,is_enabled=true;

update public.categories set name='مطاعم وأكل',business_enabled=true where id='food';
update public.categories set name='سوبر ماركت وأغذية',business_enabled=true where id='grocery';
update public.categories set name='صحة',business_enabled=true where id='health';
update public.categories set name='تجميل',business_enabled=true where id='beauty';
update public.categories set name='صنايعية',business_enabled=true where id='services';
update public.categories set name='خدمات منزلية وعامة',business_enabled=true where id='home_services';
update public.categories set name='سيارات',business_enabled=true where id='car_services';
update public.categories set name='تعليم',business_enabled=true where id='education';
update public.categories set name='رياضة وترفيه',business_enabled=true where id='games';
update public.categories set name='محلات',business_enabled=true where id='shops';
update public.categories set name='توصيل ونقل',business_enabled=true where id='delivery';
update public.categories set name='مشروعات منزلية وشغل يدوي',business_enabled=true where id='homebiz';
update public.categories set name='العقارات',business_enabled=true where id='property';

update public.app_sections set name='مطاعم وأكل',description='المطاعم والكافيهات والوجبات والحلويات والمخبوزات',sort_order=10,is_enabled=true where id='food';
update public.app_sections set name='سوبر ماركت وأغذية',description='السوبر ماركت والأسماك والدواجن والألبان والعطارة',sort_order=20,is_enabled=true where id='grocery';
update public.app_sections set name='صحة',description='الصيدليات والعيادات والتحاليل والعلاج والطب البيطري',sort_order=30,is_enabled=true where id='health';
update public.app_sections set name='تجميل',description='الكوافير ومراكز التجميل ومستحضرات العناية',sort_order=40,is_enabled=true where id='beauty';
update public.app_sections set name='صنايعية',description='الحرف والصيانة والتشطيبات والأعمال الفنية',sort_order=50,is_enabled=true where id='services';
update public.app_sections set name='خدمات منزلية وعامة',description='التنظيف والمغاسل ومكافحة الحشرات والنقل والتصوير والخدمات العامة',sort_order=60,is_enabled=true where id='home_services';
update public.app_sections set name='سيارات',description='جميع خدمات السيارات والصيانة وقطع الغيار',sort_order=70,is_enabled=true where id='car_services';
update public.app_sections set name='تعليم',description='الحضانات والدروس واللغات والتحفيظ والتدريب',sort_order=80,is_enabled=true where id='education';
update public.app_sections set name='رياضة وترفيه',description='الجيم والأكاديميات الرياضية وأماكن الترفيه',sort_order=90,is_enabled=true where id='games';
update public.app_sections set name='محلات',description='المتاجر والأدوات المنزلية والملابس والألعاب والزهور',sort_order=100,is_enabled=true where id='shops';
update public.app_sections set name='توصيل ونقل',description='توصيل الطلبات والمشاوير ونقل الأغراض',sort_order=110,is_enabled=true where id='delivery';
update public.app_sections set name='مشروعات منزلية وشغل يدوي',description='المشروعات المنزلية والخياطة والتطريز والطباعة والهدايا',sort_order=120,is_enabled=true where id='homebiz';
update public.app_sections set name='العقارات',description='بيع وإيجار وتسويق العقارات',sort_order=130,is_enabled=true where id='property';

-- 2) Pause the composite FK and validator while the specialty IDs are re-homed.
drop trigger if exists business_subcategory_check on public.businesses;
alter table public.businesses drop constraint if exists businesses_subcategory_fk;

-- Merge known duplicate specialties before moving their canonical rows.
update public.businesses b
set category_id='food',subcategory_id=target.id
from public.business_subcategories old,public.business_subcategories target
where old.category_id='shops' and old.name='مخبوزات'
  and target.category_id='food' and target.name='مخبوزات'
  and b.subcategory_id=old.id;
delete from public.business_subcategories where category_id='shops' and name='مخبوزات';

update public.businesses b
set category_id='education',subcategory_id=target.id
from public.business_subcategories old,public.business_subcategories target
where old.category_id='education' and old.name='حضانة أطفال'
  and target.category_id='education' and target.name='حضانة'
  and b.subcategory_id=old.id;
delete from public.business_subcategories where category_id='education' and name='حضانة أطفال';

update public.businesses b
set category_id='car_services',subcategory_id=target.id
from public.business_subcategories old,public.business_subcategories target
where old.category_id='services' and old.name='صيانة سيارات'
  and target.category_id='car_services' and target.name='مراكز صيانة السيارات'
  and b.subcategory_id=old.id;
delete from public.business_subcategories where category_id='services' and name='صيانة سيارات';

-- Re-home existing specialty rows. IDs are retained unless a duplicate was merged above.
update public.business_subcategories set category_id='food'
where (category_id='shops' and name in ('مطاعم','كافيهات','عصائر وآيس كريم'))
   or (category_id='shops' and name='مخبوزات');
update public.business_subcategories set category_id='grocery'
where category_id='shops' and name in ('أسماك','ألبان وأجبان','جزارة','خضار وفاكهة','دواجن','سوبر ماركت','عطارة');
update public.business_subcategories set category_id='health'
where category_id='shops' and name='صيدليات';
update public.business_subcategories set category_id='beauty',name='مستحضرات'
where category_id='homebiz' and name='مستحضرات وعناية شخصية';
update public.business_subcategories set category_id='beauty'
where category_id='services' and name in ('كوافير حريمي','حلاق وكوافير رجالي','مراكز تجميل وعناية شخصية');
update public.business_subcategories set category_id='games'
where category_id='services' and name in ('أكاديميات رياضية','جيم ولياقة بدنية');
update public.business_subcategories set category_id='home_services'
where category_id='services' and name in ('تنظيف','حدائق وزراعة','تصوير فوتوغرافي','مغسلة وكي ملابس','مكافحة حشرات','نقل عفش');
update public.business_subcategories set category_id='services'
where category_id='property' and name='تشطيبات';

update public.business_subcategories set name='عصائر' where category_id='food' and name='عصائر وآيس كريم';
update public.business_subcategories set name='مراكز تجميل' where category_id='beauty' and name='مراكز تجميل وعناية شخصية';
update public.business_subcategories set name='حلاقة رجالي' where category_id='beauty' and name='حلاق وكوافير رجالي';

-- Seed the complete agreed specialty directory; conflict rows are enabled, never duplicated.
insert into public.business_subcategories(category_id,name,enabled) values
 ('food','مطاعم',true),('food','كافيهات',true),('food','عصائر',true),('food','حلويات',true),('food','مخبوزات',true),('food','وجبات منزلية',true),('food','وجبات مجمدة',true),
 ('grocery','سوبر ماركت',true),('grocery','أسماك',true),('grocery','دواجن',true),('grocery','ألبان وأجبان',true),('grocery','عطارة',true),('grocery','جزارة',true),('grocery','خضار وفاكهة',true),
 ('health','صيدليات',true),('health','أطفال',true),('health','باطنة',true),('health','جلدية',true),('health','نساء وتوليد',true),('health','عيادات',true),('health','عيادات أسنان',true),('health','تحاليل',true),('health','مراكز أشعة',true),('health','علاج طبيعي',true),('health','تغذية علاجية',true),('health','عيادات بيطرية',true),
 ('beauty','كوافير حريمي',true),('beauty','حلاقة رجالي',true),('beauty','مراكز تجميل',true),('beauty','مستحضرات',true),
 ('services','كهرباء',true),('services','نجارة',true),('services','ألوميتال',true),('services','تكييف وتبريد',true),('services','أقفال ومفاتيح',true),('services','تشطيبات',true),('services','صيانة أجهزة',true),('services','صيانة موبايلات وكمبيوتر',true),('services','سباكة',true),('services','دهانات',true),('services','تصليح أحذية وشنط',true),
 ('home_services','تنظيف',true),('home_services','مغسلة وكي ملابس',true),('home_services','مكافحة حشرات',true),('home_services','نقل عفش',true),('home_services','حدائق وزراعة',true),('home_services','تصوير فوتوغرافي',true),
 ('car_services','مراكز صيانة السيارات',true),('car_services','ميكانيكا السيارات',true),('car_services','كهرباء السيارات',true),('car_services','قطع غيار السيارات',true),('car_services','إطارات وبطاريات',true),('car_services','غسيل وتلميع السيارات',true),('car_services','زينة وإكسسوارات السيارات',true),('car_services','فحص السيارات',true),
 ('education','حضانة',true),('education','دروس',true),('education','لغات',true),('education','تحفيظ قرآن',true),('education','تخاطب وتنمية مهارات',true),('education','تدريب',true),('education','تأسيس أطفال',true),('education','مراكز تعليمية',true),
 ('games','جيم ولياقة بدنية',true),('games','أكاديميات رياضية',true),('games','أماكن الترفيه والألعاب',true),('games','مراكز الأنشطة الترفيهية',true),
 ('shops','أدوات منزلية',true),('shops','أدوات سباكة',true),('shops','أدوات كهربائية',true),('shops','أحذية وشنط',true),('shops','ملابس',true),('shops','موبايلات وإكسسوارات',true),('shops','مكتبة وأدوات مدرسية',true),('shops','متاجر ألعاب الفيديو',true),('shops','محلات ألعاب الأطفال',true),('shops','زهور وهدايا',true),('shops','مستلزمات حيوانات أليفة',true),
 ('delivery','توصيل طلبات',true),('delivery','مشاوير ونقل محلي',true),('delivery','نقل أغراض',true),
 ('homebiz','خياطة',true),('homebiz','تطريز وتفصيل',true),('homebiz','طباعة وهدايا',true),('homebiz','هدايا وأعمال يدوية',true),('homebiz','منتجات منزلية',true),
 ('property','بيع',true),('property','إيجار',true),('property','تسويق عقاري',true)
on conflict(category_id,name) do update set enabled=true;

-- Enable the real-estate actions explicitly; this is data gating, not a code feature flag.
update public.business_subcategories set enabled=true
where category_id='property' and name in ('بيع','إيجار','تسويق عقاري');

-- Move each classified business with its specialty's canonical primary category.
update public.businesses b
set category_id=s.category_id
from public.business_subcategories s
where s.id=b.subcategory_id and b.category_id is distinct from s.category_id;

-- Rebuild the FK and specialty validator after all rows agree.
alter table public.businesses
 add constraint businesses_subcategory_fk
 foreign key(category_id,subcategory_id)
 references public.business_subcategories(category_id,id);

create or replace function nargis_private.validate_business_subcategory()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.subcategory_id is null then return new; end if;
 if tg_op='UPDATE' and new.subcategory_id is not distinct from old.subcategory_id
    and new.category_id is not distinct from old.category_id then return new; end if;
 if not exists(select 1 from public.business_subcategories s
   where s.id=new.subcategory_id and s.category_id=new.category_id and s.enabled) then
   raise exception 'inactive specialty' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function nargis_private.validate_business_subcategory() from public,anon,authenticated;
create trigger business_subcategory_check before insert or update of category_id,subcategory_id
on public.businesses for each row execute function nargis_private.validate_business_subcategory();

-- 3) A specialty can opt into only explicitly related secondary directories.
create table if not exists public.business_subcategory_directory_sections(
 subcategory_id uuid not null references public.business_subcategories(id) on delete cascade,
 section_id text not null references public.app_sections(id) on update cascade on delete restrict,
 primary key(subcategory_id,section_id)
);
alter table public.business_subcategory_directory_sections enable row level security;
revoke all on public.business_subcategory_directory_sections from public,anon,authenticated;
grant select on public.business_subcategory_directory_sections to anon,authenticated;
drop policy if exists business_subcategory_directory_sections_read on public.business_subcategory_directory_sections;
create policy business_subcategory_directory_sections_read on public.business_subcategory_directory_sections
 for select to anon,authenticated using (
  exists(select 1 from public.app_sections a where a.id=section_id and a.is_enabled)
 );

drop policy if exists nargis_active_session_guard on public.business_subcategory_directory_sections;
create policy nargis_active_session_guard on public.business_subcategory_directory_sections
as restrictive for all to authenticated
using ((select nargis_private.is_account_access_allowed((select auth.uid()),(select (nullif(((select auth.jwt()) ->> 'session_id'::text),''))::uuid))))
with check ((select nargis_private.is_account_access_allowed((select auth.uid()),(select (nullif(((select auth.jwt()) ->> 'session_id'::text),''))::uuid))));

insert into public.business_subcategory_directory_sections(subcategory_id,section_id)
select s.id,v.section_id
from public.business_subcategories s
join (values
 ('food','وجبات منزلية','homebiz'),
 ('food','وجبات مجمدة','homebiz'),
 ('food','حلويات','homebiz'),
 ('food','مخبوزات','homebiz'),
 ('grocery','سوبر ماركت','shops'),
 ('grocery','أسماك','shops'),
 ('grocery','دواجن','shops'),
 ('grocery','ألبان وأجبان','shops'),
 ('grocery','عطارة','shops'),
 ('grocery','جزارة','shops'),
 ('grocery','خضار وفاكهة','shops'),
 ('beauty','مستحضرات','shops'),
 ('car_services','قطع غيار السيارات','shops'),
 ('car_services','إطارات وبطاريات','shops'),
 ('car_services','زينة وإكسسوارات السيارات','shops'),
 ('shops','أدوات سباكة','services'),
 ('shops','أدوات كهربائية','services'),
 ('homebiz','منتجات منزلية','shops'),
 ('homebiz','هدايا وأعمال يدوية','shops'),
 ('homebiz','طباعة وهدايا','shops')
) as v(category_id,specialty_name,section_id) on v.category_id=s.category_id and v.specialty_name=s.name
on conflict do nothing;

-- Keep the primary directory synchronized and purge stale or unrelated secondary placements
-- whenever an owner changes the selected specialty.
create or replace function nargis_private.sync_business_directory_taxonomy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.business_directory_sections(business_id,section_id)
 values(new.id,new.category_id) on conflict do nothing;
 delete from public.business_directory_sections m
 where m.business_id=new.id and m.section_id<>new.category_id
   and not exists(select 1 from public.business_subcategory_directory_sections x
     where x.subcategory_id=new.subcategory_id and x.section_id=m.section_id);
 return new;
end $$;
revoke all on function nargis_private.sync_business_directory_taxonomy() from public,anon,authenticated;
drop trigger if exists businesses_primary_directory_section on public.businesses;
create trigger businesses_primary_directory_section
after insert or update of category_id,subcategory_id on public.businesses
for each row execute function nargis_private.sync_business_directory_taxonomy();

-- Keep the primary directory synchronized and only retain explicitly allowed extras.
insert into public.business_directory_sections(business_id,section_id)
select id,category_id from public.businesses
on conflict do nothing;

delete from public.business_directory_sections m
where not exists(select 1 from public.businesses b where b.id=m.business_id)
   or not exists(
     select 1 from public.businesses b
     where b.id=m.business_id and (
       m.section_id=b.category_id
       or exists(select 1 from public.business_subcategory_directory_sections x
         where x.subcategory_id=b.subcategory_id and x.section_id=m.section_id)
     )
   );

-- 4) Enforce mandatory specialty for new owner submissions and owner edits.
drop policy if exists businesses_owner_insert on public.businesses;
create policy businesses_owner_insert on public.businesses
for insert to authenticated
with check (
 owner_id=(select auth.uid()) and status='pending'
 and subcategory_id is not null
 and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled)
 and exists(select 1 from public.business_subcategories s
   where s.id=subcategory_id and s.category_id=category_id and s.enabled)
);

drop policy if exists nargis_deep_update_auth on public.businesses;
create policy nargis_deep_update_auth on public.businesses
for update to authenticated
using (
 exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
 or (owner_id=(select auth.uid()) and status=any(array['pending','approved','rejected']::text[]))
)
with check (
 (
  exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))
  or (owner_id=(select auth.uid()) and status=any(array['pending','approved']::text[]) and subcategory_id is not null)
 )
 and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled)
 and (
  subcategory_id is null
  or exists(select 1 from public.business_subcategories s
    where s.id=subcategory_id and s.category_id=category_id and s.enabled)
 )
);

-- 5) Replace the owner directory RPC with primary + at most two related extras.
create or replace function public.save_business_directory_sections(
 p_business_id uuid,
 p_section_ids text[]
) returns integer
language plpgsql security definer set search_path='' as $$
declare
 b public.businesses%rowtype;
 inserted_count integer;
 selected_count integer;
begin
 if auth.uid() is null or not nargis_private.is_account_access_allowed((select auth.uid()),(select (nullif(((select auth.jwt()) ->> 'session_id'::text),''))::uuid)) then
   raise exception 'active session required' using errcode='42501';
 end if;
 if p_business_id is null or p_section_ids is null
    or cardinality(p_section_ids)<1 or cardinality(p_section_ids)>3
    or array_position(p_section_ids,null) is not null then
   raise exception 'invalid directory selection' using errcode='22023';
 end if;
 select * into b from public.businesses
 where id=p_business_id and owner_id=(select auth.uid())
   and status in ('pending','approved','rejected');
 if not found then raise exception 'business not owned or unavailable' using errcode='42501'; end if;
 if b.subcategory_id is null then raise exception 'specialty required' using errcode='23514'; end if;
 select count(distinct x) into selected_count from unnest(p_section_ids) x;
 if selected_count<>cardinality(p_section_ids) then
   raise exception 'duplicate directory selection' using errcode='22023';
 end if;
 if not (b.category_id=any(p_section_ids)) then
   raise exception 'primary directory is required' using errcode='23514';
 end if;
 if exists(select 1 from unnest(p_section_ids) x
   where not exists(select 1 from public.app_sections s where s.id=x and s.is_enabled)) then
   raise exception 'directory is unavailable' using errcode='23514';
 end if;
 if exists(select 1 from unnest(p_section_ids) x
   where x<>b.category_id and not exists(
    select 1 from public.business_subcategory_directory_sections m
    where m.subcategory_id=b.subcategory_id and m.section_id=x
   )) then
   raise exception 'unrelated directory selection' using errcode='23514';
 end if;
 delete from public.business_directory_sections m where m.business_id=p_business_id;
 insert into public.business_directory_sections(business_id,section_id)
 select p_business_id,x from unnest(p_section_ids) x on conflict do nothing;
 get diagnostics inserted_count=row_count;
 return inserted_count;
end $$;
revoke all on function public.save_business_directory_sections(uuid,text[]) from public,anon;
grant execute on function public.save_business_directory_sections(uuid,text[]) to authenticated;

commit;
