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
do $$begin if public.claim_first_admin() is not true then raise exception 'claim failed';end if;if public.v5_admin_access_status()<>'super_admin' then raise exception 'owner role failed';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if public.v5_request_admin()<>'pending' then raise exception 'request failed';end if;begin perform public.v5_admin_access_list(0);raise exception 'request list leaked';exception when insufficient_privilege then null;end;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin if not public.v5_decide_admin('10000000-0000-4000-8000-000000000004','approve',null,1) then raise exception 'approval failed';end if;if not public.v5_decide_admin('10000000-0000-4000-8000-000000000004','revoke','سحب صلاحية الاختبار',2) then raise exception 'revocation failed';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.businesses(name,description,category_id,area_id,public_phone,contact_consent,subcategory_id)
select 'متجر اختبار التكامل','متجر خاص باختبار التكامل المعزول','shops','n1','01012345678',true,id from public.business_subcategories where category_id='shops' and enabled order by id limit 1;
do $$begin if (select count(*) from public.businesses where status='pending')<>1 then raise exception 'business first review failed';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.businesses set status='approved';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
update public.businesses set description='وصف جديد لاختبار التعديل المباشر',status='pending';
insert into public.catalog_items(business_id,kind,name,description,price) select id,'product','منتج الاختبار','وصف المنتج المعزول',10 from public.businesses where status='approved';
insert into public.offers(business_id,title,description,price,old_price,starts_at,ends_at) select id,'عرض الاختبار','وصف العرض المعزول',5,10,now()-interval '1 minute',now()+interval '1 day' from public.businesses where status='approved';
insert into public.listing_photos_v5(catalog_id,image_b64) select id,'/9j/AAAAAAAAAAAA' from public.catalog_items;
insert into public.listing_photos_v5(offer_id,image_b64) select id,'/9j/BBBBBBBBBBBB' from public.offers;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
insert into public.community_posts(kind,area_id,title,description) values('request','n1','طلب منتج للاختبار','أبحث عن منتج لاختبار دورة التكامل');
do $$begin
 if (select count(*) from public.catalog_items where status='approved')<>1 then raise exception 'catalog not visible';end if;
 if (select count(*) from public.offers where status='approved')<>1 then raise exception 'offer not visible';end if;
 if (select count(*) from public.listing_photos_v5 where status='approved')<>2 then raise exception 'photos not visible';end if;
 if (select count(*) from public.community_posts where status='approved')<>1 then raise exception 'post not published';end if;
 update public.listing_photos_v5 set image_b64='/9j/CCCCCCCCCCCC';if found then raise exception 'nonowner photo edit allowed';end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.request_replies(post_id,business_id,message,price) select p.id,b.id,'المنتج متوفر لدى المتجر',10 from public.community_posts p cross join public.businesses b where p.status='approved' and b.status='approved';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if (select count(*) from public.request_replies where status='approved')<>1 then raise exception 'reply unavailable';end if;if (select count(*) from public.account_notices where entity_type='reply_received')<>1 then raise exception 'missing notification';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if exists(select 1 from public.request_replies) then raise exception 'private reply leaked';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.listing_photos_v5 set status='suspended',review_reason='مخالفة صورة الاختبار' where offer_id is not null;
update public.catalog_items set status='suspended',review_reason='مخالفة منتج الاختبار';
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin update public.catalog_items set status='approved';if found then raise exception 'moderation bypass';end if;update public.listing_photos_v5 set image_b64='/9j/CCCCCCCCCCCC' where offer_id is not null;if found then raise exception 'photo moderation bypass';end if;end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin if exists(select 1 from public.catalog_items) or exists(select 1 from public.listing_photos_v5) then raise exception 'moderated content leaked';end if;end$$;
reset role;
rollback;
\echo 'PASS V5 on actual migration history: owner, merchant, resident, publication, photo, notification, moderation'
