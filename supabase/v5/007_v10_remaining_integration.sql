\set ON_ERROR_STOP on
-- Disposable database only. Auth tables model Supabase identity shape, not real accounts.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,phone text,phone_confirmed_at timestamptz,phone_change text,email_change text);
create table auth.identities(user_id uuid references auth.users(id),provider text);
create table auth.refresh_tokens(user_id text);
create table auth.sessions(user_id uuid);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated,service_role;
\ir replay/20261208062745_canonical.sql
\ir replay/20261208062801_to_20261209031851.sql
\ir replay/20261209053336_to_20261209064510.sql
\echo 'PASS actual deployed migration history replay (auth simulation; pgTAP extension omitted)'
\ir 001_admin_access_candidate.sql
\ir 003_publication_candidate.sql
\ir 005_listing_photos_candidate.sql
-- New V10 cases only; no prior accepted functional scenarios repeated.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','abdelrahmanalaaegy@gmail.com',now()),
 ('10000000-0000-4000-8000-000000000002','merchant@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000003','resident@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000004','outsider@example.invalid',now());
insert into auth.identities select id,'google' from auth.users;
insert into nargis_private.owner_invitation(singleton,email) values(true,'abdelrahmanalaaegy@gmail.com') on conflict(singleton) do update set email=excluded.email;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
select public.claim_first_admin();
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.businesses(name,description,category_id,area_id,public_phone,contact_consent)
values('متجر اختبار الولاء','اختبار تكامل معزول للولاء والتوثيق','shops','n1','01012345678',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.businesses set status='approved';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.loyalty_programs(business_id,reward,target) select id,'مكافأة اختبار',2 from public.businesses where owner_id=auth.uid();
do $$declare b uuid; begin select id into strict b from public.businesses where owner_id=auth.uid();
 if public.submit_verification(b,'public_store','مرجع تجاري عام للاختبار',0) is not true then raise exception 'verification submission failed';end if;
 if public.submit_verification(b,'public_store','مرجع تجاري عام للاختبار',0) is not false then raise exception 'stale verification accepted';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.loyalty_programs set status='approved';
update public.business_verifications set status='rejected',review_reason='سبب رفض اختباري واضح';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.moderation_appeals(entity_type,entity_id,revision,message) select 'business_verifications',business_id,review_revision,'اعتراض اختباري واضح' from public.business_verifications where status='rejected';
do $$begin if (select count(*) from public.moderation_appeals where requester_id=auth.uid())<>1 then raise exception 'own appeal missing';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
insert into public.loyalty_members(program_id) select id from public.loyalty_programs where status='approved';
do $$begin if (select count(*) from public.loyalty_members where balance=0)<>1 then raise exception 'loyalty join failed';end if;
 if exists(select 1 from public.verification_details) or exists(select 1 from public.moderation_appeals) then raise exception 'private verification/appeal leaked';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.loyalty_events(member_id,action) select id,'stamp' from public.loyalty_members;
do $$begin if (select count(*) from public.loyalty_members where balance=1)<>1 then raise exception 'stamp balance wrong';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if (select count(*) from public.loyalty_members where balance=1)<>1 then raise exception 'resident balance wrong';end if;
 begin insert into public.loyalty_events(member_id,action) select id,'stamp' from public.loyalty_members;raise exception 'resident self stamp allowed';exception when insufficient_privilege then null; when raise_exception then if SQLERRM <> 'invalid loyalty membership' then raise; end if; end;
 if (select count(*) from public.loyalty_members where balance=1)<>1 then raise exception 'denied stamp changed balance';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if exists(select 1 from public.loyalty_members) or exists(select 1 from public.loyalty_events) or exists(select 1 from public.verification_details) or exists(select 1 from public.moderation_appeals) then raise exception 'foreign private data leaked';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.moderation_appeals set status='accepted',response='تم قبول مراجعة الاختبار' where status='pending';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin if (select count(*) from public.moderation_appeals where status='accepted' and requester_id=auth.uid())<>1 then raise exception 'appeal outcome missing';end if;end$$;
reset role;
rollback;
\echo 'PASS V10 new integrated loyalty, verification, appeal and cross-account denial (disposable database)'
