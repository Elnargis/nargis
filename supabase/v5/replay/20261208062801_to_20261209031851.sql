-- 20261208062801 nargis_phone_auth_v1_verified
-- Candidate migration, for disposable Supabase acceptance before hosted deployment.
-- No OTP means phone_confirmed_at is technical auto-confirmation, NOT proof of ownership.
-- Preserve existing auth records; never grant admin membership from a phone number.
begin;
create or replace function nargis_private.guard_phone_auth_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p text := nullif(new.phone, ''); e text := nullif(new.email, '');
begin
  if tg_op = 'UPDATE' then
    -- No unverified phone/email reassignment via the public Auth API.
    if nullif(old.phone,'') is distinct from p or nullif(old.email,'') is distinct from e
       or (nullif(new.phone_change,'') is not null and new.phone_change is distinct from old.phone_change)
       or (nullif(new.email_change,'') is not null and new.email_change is distinct from old.email_change) then
      raise exception 'Identity changes require reviewed recovery' using errcode='23514';
    end if;
    return new;
  end if;
  if p is not null then
    -- GoTrue stores international phone numbers as digits, without the plus.
    if char_length(p) <> 12 or p !~ '^201[0125][0-9]{8}$' or e is not null then
      raise exception 'Egyptian mobile number required' using errcode='23514';
    end if;
  elsif e is null or not exists (
    select 1 from nargis_private.owner_invitation i
      where i.email=lower(trim(e)) and i.claimed_at is null
  ) then
    raise exception 'Egyptian mobile number or invited owner required' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function nargis_private.guard_phone_auth_v1() from public, anon, authenticated;
create trigger nargis_guard_phone_auth_v1 before insert or update of phone,email,phone_change,email_change on auth.users
for each row execute function nargis_private.guard_phone_auth_v1();
commit;


-- Candidate migration: isolated acceptance only.
begin;
create table nargis_private.phone_recovery_v1 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 issued_by uuid not null references auth.users(id),
 code_hash bytea not null unique,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null,
 claimed_at timestamptz,
 completed_at timestamptz,
 check(expires_at>issued_at)
);
alter table nargis_private.phone_recovery_v1 enable row level security;
revoke all on nargis_private.phone_recovery_v1 from public,anon,authenticated,service_role;
create function nargis_private.issue_phone_recovery_v1(p_phone text,p_reviewed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target uuid; code text;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) or p_reviewed is distinct from true then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 if p_phone is null or length(p_phone)<>11 or p_phone !~ '^01[0125][0-9]{8}$' then
  raise exception 'Egyptian mobile required' using errcode='23514';
 end if;
 select u.id into target from auth.users u where u.phone='20'||substring(p_phone from 2)
 and not exists(select 1 from public.admin_members a where a.user_id=u.id);
 if target is null then raise exception 'No eligible account' using errcode='22023'; end if;
 code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into nargis_private.phone_recovery_v1(user_id,issued_by,code_hash,issued_at,expires_at)
 values(target,actor,sha256(convert_to(code,'UTF8')),now(),now()+interval '15 minutes')
 on conflict(user_id) do update set issued_by=excluded.issued_by,code_hash=excluded.code_hash,
 issued_at=excluded.issued_at,expires_at=excluded.expires_at,claimed_at=null,completed_at=null;
 return code;
end $$;
create function public.issue_phone_recovery_v1(p_phone text,p_reviewed boolean)
returns text language sql security invoker set search_path='' as $$select nargis_private.issue_phone_recovery_v1(p_phone,p_reviewed)$$;
revoke all on function nargis_private.issue_phone_recovery_v1(text,boolean),public.issue_phone_recovery_v1(text,boolean) from public,anon,authenticated,service_role;
grant execute on function nargis_private.issue_phone_recovery_v1(text,boolean),public.issue_phone_recovery_v1(text,boolean) to authenticated;

-- Only the server may consume a recovery capability. Atomic claim prevents replay.
create function nargis_private.claim_phone_recovery_v1(p_code text)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if p_code is null or length(p_code)<>64 or p_code !~ '^[0-9a-f]{64}$' then return null; end if;
 update nargis_private.phone_recovery_v1 r set claimed_at=now()
 where r.code_hash=sha256(convert_to(p_code,'UTF8')) and r.expires_at>now()
 and r.claimed_at is null and r.completed_at is null
 and exists(select 1 from auth.users u where u.id=r.user_id and u.phone ~ '^201[0125][0-9]{8}$')
 and not exists(select 1 from public.admin_members a where a.user_id=r.user_id)
 returning r.user_id into target;
 return target;
end $$;
create function public.claim_phone_recovery_v1(p_code text)
returns uuid language sql security invoker set search_path='' as $$select nargis_private.claim_phone_recovery_v1(p_code)$$;
revoke all on function nargis_private.claim_phone_recovery_v1(text),public.claim_phone_recovery_v1(text) from public,anon,authenticated,service_role;
grant usage on schema nargis_private to service_role;
grant execute on function nargis_private.claim_phone_recovery_v1(text),public.claim_phone_recovery_v1(text) to service_role;

-- Invalidate refresh sessions, not existing short-lived access JWTs.
create function nargis_private.finish_phone_recovery_v1(p_code text,p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update nargis_private.phone_recovery_v1 r set completed_at=now()
 where r.user_id=p_user and r.code_hash=sha256(convert_to(p_code,'UTF8'))
 and r.claimed_at is not null and r.completed_at is null;
 if not found then return false;end if;
 delete from auth.refresh_tokens where user_id=p_user::text;
 delete from auth.sessions where user_id=p_user;
 return true;
end $$;
create function public.finish_phone_recovery_v1(p_code text,p_user uuid)
returns boolean language sql security invoker set search_path='' as $$select nargis_private.finish_phone_recovery_v1(p_code,p_user)$$;
revoke all on function nargis_private.finish_phone_recovery_v1(text,uuid),public.finish_phone_recovery_v1(text,uuid) from public,anon,authenticated,service_role;
grant execute on function nargis_private.finish_phone_recovery_v1(text,uuid),public.finish_phone_recovery_v1(text,uuid) to service_role;
commit;


-- 20261208092052 nargis_profile_contact_email_auth_v2
-- Profile contact numbers are optional Egyptian mobile numbers, not Auth identities.
alter table public.profiles add column contact_phone text;
alter table public.profiles add constraint profiles_contact_phone_check
 check(contact_phone is null or contact_phone ~ '^01[0-9]{9}$');
create unique index profiles_contact_phone_unique on public.profiles(contact_phone) where contact_phone is not null;
grant select(contact_phone) on public.profiles to authenticated;
grant insert(contact_phone),update(contact_phone) on public.profiles to authenticated;
create or replace function nargis_private.guard_email_auth_v2()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
 e text := nullif(trim(new.email), '');
 p text := nullif(new.phone, '');
begin
 if tg_op = 'UPDATE' then
  if nullif(old.phone,'') is distinct from p
     or nullif(old.email,'') is distinct from e
     or (nullif(new.phone_change,'') is not null and new.phone_change is distinct from old.phone_change)
     or (nullif(new.email_change,'') is not null and new.email_change is distinct from old.email_change) then
   raise exception 'Auth identity changes require verified account workflow' using errcode='23514';
  end if;
  return new;
 end if;
 if e is null or p is not null then
  raise exception 'Email identity required; phone Auth is disabled' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function nargis_private.guard_email_auth_v2() from public,anon,authenticated;
drop trigger if exists nargis_guard_phone_auth_v1 on auth.users;
create trigger nargis_guard_email_auth_v2
 before insert or update of phone,email,phone_change,email_change on auth.users
 for each row execute function nargis_private.guard_email_auth_v2();

-- 20261208092921 nargis_retire_phone_recovery
revoke all on function nargis_private.issue_phone_recovery_v1(text,boolean) from public,anon,authenticated,service_role;
revoke all on function public.issue_phone_recovery_v1(text,boolean) from public,anon,authenticated,service_role;
revoke all on function nargis_private.claim_phone_recovery_v1(text) from public,anon,authenticated,service_role;
revoke all on function public.claim_phone_recovery_v1(text) from public,anon,authenticated,service_role;
revoke all on function nargis_private.finish_phone_recovery_v1(text,uuid) from public,anon,authenticated,service_role;
revoke all on function public.finish_phone_recovery_v1(text,uuid) from public,anon,authenticated,service_role;

-- 20261208215459 profile_private_building_number
alter table public.profiles add column building_number text constraint profiles_building_number_check check (building_number is null or (char_length(btrim(building_number)) between 1 and 20 and building_number=btrim(building_number)));
grant select (building_number), insert (building_number), update (building_number) on public.profiles to authenticated;
comment on column public.profiles.building_number is 'Private self-reported building number; not public directory or verified address.';

-- 20261209002808 private_store_rating_feedback

create table nargis_private.business_ratings (
 business_id uuid not null references public.businesses(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 stars smallint not null check (stars between 1 and 5),
 reason text not null check (char_length(btrim(reason)) between 3 and 500),
 updated_at timestamptz not null default now(),
 primary key(business_id,reviewer_id)
);
alter table nargis_private.business_ratings enable row level security;
revoke all on nargis_private.business_ratings from public,anon,authenticated;
create function public.business_rating_summary(p_business_id uuid)
returns table(average_stars numeric,rating_count bigint)
language sql stable security definer set search_path='' as $$
 select round(avg(r.stars),1),count(r.stars)
 from public.businesses b left join nargis_private.business_ratings r on r.business_id=b.id
 where b.id=p_business_id and b.status='approved' and not b.paused
 having count(b.id)>0
$$;
revoke all on function public.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function public.business_rating_summary(uuid) to anon,authenticated;
create function nargis_private.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'verified account required' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid) then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $$;
revoke all on function nargis_private.submit_business_rating(uuid,integer,text) from public,anon,authenticated;
grant execute on function nargis_private.submit_business_rating(uuid,integer,text) to authenticated;
create function public.submit_business_rating(p_business_id uuid,p_stars integer,p_reason text)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.submit_business_rating(p_business_id,p_stars,p_reason) $$;
revoke all on function public.submit_business_rating(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.submit_business_rating(uuid,integer,text) to authenticated;
create function nargis_private.business_rating_feedback(p_business_id uuid,p_offset integer)
returns table(business_id uuid,business_name text,stars smallint,reason text,updated_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); is_admin boolean;
begin
 if uid is null then raise exception 'authentication required' using errcode='42501'; end if;
 select exists(select 1 from public.admin_members a where a.user_id=uid) into is_admin;
 if not is_admin and (p_business_id is null or not exists(select 1 from public.businesses b where b.id=p_business_id and b.owner_id=uid)) then raise exception 'feedback not allowed' using errcode='42501'; end if;
 return query select r.business_id,b.name,r.stars,r.reason,r.updated_at from nargis_private.business_ratings r join public.businesses b on b.id=r.business_id
 where (p_business_id is null or r.business_id=p_business_id) and (is_admin or b.owner_id=uid)
 order by r.updated_at desc,r.business_id,r.reviewer_id limit 25 offset greatest(0,least(coalesce(p_offset,0),10000));
end $$;
revoke all on function nargis_private.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function nargis_private.business_rating_feedback(uuid,integer) to authenticated;
create function public.business_rating_feedback(p_business_id uuid default null,p_offset integer default 0)
returns table(business_id uuid,business_name text,stars smallint,reason text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from nargis_private.business_rating_feedback(p_business_id,p_offset) $$;
revoke all on function public.business_rating_feedback(uuid,integer) from public,anon,authenticated;
grant execute on function public.business_rating_feedback(uuid,integer) to authenticated;


-- 20261209002930 batch_public_rating_summaries
create function public.business_rating_summaries(p_business_ids uuid[])
returns table(business_id uuid,average_stars numeric,rating_count bigint)
language sql stable security invoker set search_path='' as $$
 select x.id,s.average_stars,s.rating_count
 from (select distinct id from unnest(p_business_ids) id limit 30) x
 cross join lateral public.business_rating_summary(x.id) s
$$;
revoke all on function public.business_rating_summaries(uuid[]) from public,anon,authenticated;
grant execute on function public.business_rating_summaries(uuid[]) to anon,authenticated;

-- 20261209011748 isolate_rating_aggregate_definer
-- The only anonymous privileged operation is a public aggregate, isolated from the private feedback schema.
create schema nargis_rating_internal;
revoke all on schema nargis_rating_internal from public,anon,authenticated;
grant usage on schema nargis_rating_internal to anon,authenticated;
alter function public.business_rating_summary(uuid) set schema nargis_rating_internal;
revoke all on function nargis_rating_internal.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function nargis_rating_internal.business_rating_summary(uuid) to anon,authenticated;
create function public.business_rating_summary(p_business_id uuid)
returns table(average_stars numeric,rating_count bigint)
language sql stable security invoker set search_path='' as $$
 select * from nargis_rating_internal.business_rating_summary(p_business_id)
$$;
revoke all on function public.business_rating_summary(uuid) from public,anon,authenticated;
grant execute on function public.business_rating_summary(uuid) to anon,authenticated;


-- 20261209031355 nargis_profile_validation_activity_specialties
alter table public.profiles add constraint profiles_building_area_range_v1 check (building_number is null or case when building_number ~ '^[1-9][0-9]{0,2}$' then case area_id when 'n1' then building_number::int between 1 and 645 when 'n2' then building_number::int between 1 and 309 else false end else false end) not valid;
alter table public.profiles add constraint profiles_name_letters_v1 check (btrim(display_name) ~ '^[[:alpha:]][[:alpha:] .''-]*$' and btrim(display_name) ~ '[[:alpha:]].*[[:alpha:]]') not valid;
alter table public.profiles add constraint profiles_egyptian_mobile_v1 check (contact_phone is null or contact_phone ~ '^01[0125][0-9]{8}$') not valid;
alter table public.businesses add constraint businesses_meaningful_text_v1 check (name ~ '[[:alpha:]]' and description ~ '[[:alpha:]]') not valid;
alter table public.community_posts add constraint community_posts_meaningful_text_v1 check (title ~ '[[:alpha:]]' and description ~ '[[:alpha:]]') not valid;
alter table public.catalog_items add constraint catalog_items_meaningful_text_v1 check (name ~ '[[:alpha:]]' and (btrim(description) = '' or description ~ '[[:alpha:]]')) not valid;
alter table public.offers add constraint offers_meaningful_text_v1 check (title ~ '[[:alpha:]]' and description ~ '[[:alpha:]]') not valid;
alter table public.request_replies add constraint request_replies_meaningful_text_v1 check (message ~ '[[:alpha:]]') not valid;
insert into public.business_subcategories(category_id,name) values
('services','جيم ولياقة بدنية'),('services','كوافير حريمي'),('services','حلاق وكوافير رجالي'),('services','مراكز تجميل وعناية شخصية'),('services','أكاديميات رياضية'),('services','مغسلة وكي ملابس'),('services','مكافحة حشرات'),('services','صيانة موبايلات وكمبيوتر'),('services','صيانة سيارات'),('services','تصليح أحذية وشنط'),('services','تصوير فوتوغرافي'),('services','حدائق وزراعة'),('services','نقل عفش'),('services','أقفال ومفاتيح'),
('education','حضانة أطفال'),('education','مراكز تعليمية'),('education','تحفيظ قرآن'),('education','لغات'),('education','تأسيس أطفال'),('education','تخاطب وتنمية مهارات'),
('shops','جزارة'),('shops','دواجن'),('shops','أسماك'),('shops','ألبان وأجبان'),('shops','عطارة'),('shops','مكتبة وأدوات مدرسية'),('shops','أحذية وشنط'),('shops','أدوات كهربائية'),('shops','أدوات سباكة'),('shops','موبايلات وإكسسوارات'),('shops','كافيهات'),('shops','عصائر وآيس كريم'),('shops','مستلزمات حيوانات أليفة'),('shops','زهور وهدايا'),
('health','عيادات أسنان'),('health','أطفال'),('health','باطنة'),('health','جلدية'),('health','نساء وتوليد'),('health','مراكز أشعة'),('health','عيادات بيطرية'),('health','تغذية علاجية'),
('homebiz','مستحضرات وعناية شخصية'),('homebiz','تطريز وتفصيل'),('homebiz','طباعة وهدايا'),
('delivery','مشاوير ونقل محلي'),('property','تسويق عقاري')
on conflict (category_id,name) do nothing;

-- 20261209031851 nargis_public_input_guardrails
alter table public.profiles add constraint profiles_no_repeated_text_v1 check ((regexp_replace(display_name,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.businesses add constraint businesses_no_repeated_text_v1 check ((regexp_replace(name,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$') and (regexp_replace(description,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.community_posts add constraint community_posts_no_repeated_text_v1 check ((regexp_replace(title,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$') and (regexp_replace(description,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.catalog_items add constraint catalog_items_no_repeated_text_v1 check ((regexp_replace(name,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$') and (regexp_replace(description,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.offers add constraint offers_no_repeated_text_v1 check ((regexp_replace(title,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$') and (regexp_replace(description,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.request_replies add constraint request_replies_no_repeated_text_v1 check ((regexp_replace(message,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.business_subcategories add constraint business_subcategories_no_repeated_text_v1 check ((regexp_replace(name,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.group_campaigns add constraint group_campaigns_no_repeated_text_v1 check ((regexp_replace(title,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$') and (regexp_replace(description,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.loyalty_programs add constraint loyalty_programs_no_repeated_text_v1 check ((regexp_replace(reward,'[^[:alpha:]]','','g') !~* '^([[:alpha:]])\1{4,}$')) not valid;
alter table public.group_campaigns add constraint group_campaigns_meaningful_text_v1 check (title ~ '[[:alpha:]]' and description ~ '[[:alpha:]]') not valid;
alter table public.loyalty_programs add constraint loyalty_programs_meaningful_text_v1 check (reward ~ '[[:alpha:]]') not valid;
alter table public.business_subcategories add constraint business_subcategories_meaningful_text_v1 check (name ~ '[[:alpha:]]') not valid;
alter table public.catalog_items add constraint catalog_items_price_finite_range_v1 check (price is null or price between 0 and 9999999999) not valid;
alter table public.community_posts add constraint community_posts_price_finite_range_v1 check (price is null or price between 0 and 9999999999) not valid;
alter table public.offers add constraint offers_price_finite_range_v1 check (price is null or price between 0 and 9999999999) not valid;
alter table public.offers add constraint offers_old_price_finite_range_v1 check (old_price is null or old_price between 0 and 9999999999) not valid;
alter table public.request_replies add constraint request_replies_price_finite_range_v1 check (price is null or price between 0 and 9999999999) not valid;
alter table public.group_campaigns add constraint group_campaigns_price_finite_range_v1 check (price is null or price between 0 and 9999999999) not valid;
