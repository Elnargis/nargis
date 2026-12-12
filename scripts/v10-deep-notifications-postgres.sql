\set ON_ERROR_STOP on
do $$
declare t text; def text; ok boolean;
begin
 foreach t in array array[
  'nargis_growth_private.push_config_v1',
  'nargis_growth_private.push_subscriptions_v1',
  'nargis_growth_private.push_jobs_v1',
  'nargis_growth_private.notification_permissions_v2',
  'public.notice_preferences_v2',
  'public.smart_broadcasts_v1',
  'public.smart_notice_inbox_v1'
 ] loop
  if not exists(select 1 from pg_class c where c.oid=to_regclass(t) and c.relrowsecurity) then
   raise exception 'RLS is not enabled on %',t;
  end if;
 end loop;
 if has_table_privilege('anon','nargis_growth_private.push_config_v1','SELECT')
  or has_table_privilege('authenticated','nargis_growth_private.push_config_v1','SELECT')
  or has_table_privilege('anon','nargis_growth_private.push_subscriptions_v1','SELECT')
  or has_table_privilege('authenticated','nargis_growth_private.push_subscriptions_v1','SELECT')
  or has_table_privilege('anon','nargis_growth_private.push_jobs_v1','SELECT')
  or has_table_privilege('authenticated','nargis_growth_private.push_jobs_v1','SELECT') then
  raise exception 'private push tables are directly readable';
 end if;
 if not has_table_privilege('service_role','nargis_growth_private.push_jobs_v1','SELECT') then
  raise exception 'service_role lost push worker table access';
 end if;
 if has_function_privilege('anon','public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamp with time zone,boolean,text,text)','EXECUTE')
  or not has_function_privilege('authenticated','public.smart_broadcast_v2(text,text,text,text,text,boolean,text,timestamp with time zone,boolean,text,text)','EXECUTE') then
  raise exception 'broadcast RPC grants are not least-privilege';
 end if;
 if has_function_privilege('anon','public.push_worker_claim_v1(integer)','EXECUTE')
  or has_function_privilege('authenticated','public.push_worker_claim_v1(integer)','EXECUTE')
  or not has_function_privilege('service_role','public.push_worker_claim_v1(integer)','EXECUTE') then
  raise exception 'push worker claim RPC grants are not least-privilege';
 end if;
 select pg_get_constraintdef(oid) into def from pg_constraint
 where conrelid='public.smart_broadcasts_v1'::regclass and conname='smart_broadcasts_v1_destination_check';
 if def is null or position('listing' in def)=0 or position('post' in def)=0 then
  raise exception 'destination CHECK constraint was not widened for the V10 routes';
 end if;
end $$;
\echo 'PASS V10 push/broadcast RLS, table grants, RPC grants and destination CHECK'

-- Disposable fixtures are created by the PostgreSQL superuser; all RPC checks execute as authenticated.
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000001','admin@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000002','merchant@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000003','resident@example.invalid',now());
insert into public.profiles(id,display_name,area_id) values
 ('10000000-0000-4000-8000-000000000003','مقيم اختبار','n1');
insert into public.admin_members(user_id) values('10000000-0000-4000-8000-000000000001');
insert into nargis_growth_private.notification_permissions_v2(user_id,can_send,can_manage)
 values('10000000-0000-4000-8000-000000000001',true,true);
insert into public.notice_preferences_v2(user_id,app_role,marketing_enabled,categories) values
 ('10000000-0000-4000-8000-000000000003','resident',true,'{}'),
 ('10000000-0000-4000-8000-000000000002','resident',true,'{}');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
insert into public.businesses(name,description,category_id,area_id,public_phone,contact_consent)
 values('نشاط اختبار الإشعارات','نشاط منشور لاختبار وجهة الإشعار','shops','n1','01012345678',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.businesses set status='approved',paused=false where owner_id='10000000-0000-4000-8000-000000000002';
insert into public.catalog_items(business_id,kind,name,description,price)
 select id,'product','منتج اختبار الوجهة','وصف منتج اختبار الوجهة',10 from public.businesses where owner_id='10000000-0000-4000-8000-000000000002';
update public.catalog_items set status='approved',available=true where business_id in (select id from public.businesses where owner_id='10000000-0000-4000-8000-000000000002');
insert into public.offers(business_id,title,description,price,old_price,starts_at,ends_at)
 select id,'عرض اختبار الوجهة','وصف عرض اختبار الوجهة',5,10,now()-interval '1 minute',now()+interval '2 days' from public.businesses where owner_id='10000000-0000-4000-8000-000000000002';
update public.offers set status='approved',starts_at=now()-interval '1 day',ends_at=now()+interval '30 days' where business_id in (select id from public.businesses where owner_id='10000000-0000-4000-8000-000000000002');
do $$begin if not exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.status='approved' and b.status='approved' and not b.paused and o.starts_at<=now() and o.ends_at>now()+interval '1 hour') then raise exception 'offer fixture is not currently published';end if;end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
insert into public.community_posts(kind,area_id,title,description)
 values('request','n1','منشور اختبار الوجهة','وصف منشور اختبار الوجهة');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
update public.community_posts set status='approved' where author_id='10000000-0000-4000-8000-000000000003';

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$
declare v uuid; r jsonb; bad boolean;
begin
 select id into strict v from public.offers limit 1;
 r:=public.smart_broadcast_v2('resident','all',null,'اختبار عرض','رسالة اختبار',true,'#listing/offer/'||v::text,now()+interval '1 hour',true,'marketing',null);
 if coalesce((r->>'recipients')::int,-1)<0 then raise exception 'offer preview result invalid';end if;
 select id into strict v from public.catalog_items limit 1;
 r:=public.smart_broadcast_v2('resident','all',null,'اختبار منتج','رسالة اختبار',true,'#listing/product/'||v::text,now()+interval '1 hour',true,'marketing',null);
 select id into strict v from public.businesses limit 1;
 r:=public.smart_broadcast_v2('resident','all',null,'اختبار نشاط','رسالة اختبار',true,'#store/'||v::text,now()+interval '1 hour',true,'marketing',null);
 select id into strict v from public.community_posts limit 1;
 r:=public.smart_broadcast_v2('resident','all',null,'اختبار منشور','رسالة اختبار',true,'#post/'||v::text,now()+interval '1 hour',true,'general',null);
 bad:=false;
 begin
  perform public.smart_broadcast_v2('resident','all',null,'وجهة تالفة','رسالة',true,'#store/not-a-uuid',now()+interval '1 hour',true,'marketing',null);
 exception when sqlstate '22023' then bad:=true; end;
 if not bad then raise exception 'malformed destination was accepted';end if;
 bad:=false;
 begin
  select id into strict v from public.businesses limit 1;
  perform public.smart_broadcast_v2('business','all',null,'جمهور غير مسموح','رسالة',true,'#store/'||v::text,now()+interval '1 hour',true,'marketing',null);
 exception when sqlstate '22023' then bad:=true; end;
 if not bad then raise exception 'non-resident entity destination was accepted';end if;
 bad:=false;
 begin
  select id into strict v from public.businesses limit 1;
  perform public.smart_broadcast_v2('resident','all',null,'وجهة بلا موافقة','رسالة',true,'#store/'||v::text,now()+interval '1 hour',true,'general',null);
 exception when sqlstate '22023' then bad:=true; end;
 if not bad then raise exception 'marketing destination without marketing purpose was accepted';end if;
 bad:=false;
 begin
  perform public.smart_broadcast_v2('resident','all',null,'هدف غير موجود','رسالة',true,'#store/10000000-0000-4000-8000-000000000099',now()+interval '1 hour',true,'marketing',null);
 exception when sqlstate '22023' then bad:=true; end;
 if not bad then raise exception 'unpublished or missing entity destination was accepted';end if;
end $$;
reset role;
\echo 'PASS V10 exact published offer/product/store/post destination validation and invalid-target rejection'

-- Verify preference rows are visible only to their owner under RLS.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin
 if (select count(*) from public.notice_preferences_v2)<>1 then raise exception 'notice preference RLS leaked another account';end if;
end $$;
reset role;
\echo 'PASS notice preference row isolation'
