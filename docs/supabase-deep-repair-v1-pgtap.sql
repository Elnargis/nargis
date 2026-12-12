begin;
set local search_path = extensions, public, pg_catalog;
select extensions.plan(12);
insert into auth.users(id,email,email_confirmed_at) values
('e1000000-0000-4000-8000-000000000001','deep-test-owner@example.invalid',now()),
('e1000000-0000-4000-8000-000000000002','deep-test-resident@example.invalid',now()),
('e1000000-0000-4000-8000-000000000003','deep-test-admin@example.invalid',now());
insert into public.admin_members(user_id) values('e1000000-0000-4000-8000-000000000003');
insert into public.businesses(id,owner_id,name,description,category_id,area_id,public_phone,contact_consent,status)
values('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','اختبار نشاط','وصف اختبار معزول','shops','n1','01012345678',true,'approved');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
select extensions.throws_ok($q$select public.submit_business_rating('e2000000-0000-4000-8000-000000000001',5,'12345')$q$,'22023','invalid rating reason','numeric rating rejected');
select extensions.throws_ok($q$select public.submit_business_rating('e2000000-0000-4000-8000-000000000001',5,'سسسسس')$q$,'22023','invalid rating reason','repeated reason rejected');
select extensions.ok(public.submit_business_rating('e2000000-0000-4000-8000-000000000001',5,'خدمة ممتازة'),'valid rating accepted');
select extensions.ok(public.submit_business_rating('e2000000-0000-4000-8000-000000000001',4,'خدمة جيدة'),'rating update accepted');
select extensions.is((select count(*) from nargis_private.business_ratings where business_id='e2000000-0000-4000-8000-000000000001'),1::bigint,'one rating per reviewer');
select extensions.is((select average_stars from public.business_rating_summary('e2000000-0000-4000-8000-000000000001')),4::numeric,'rating summary updated');
insert into nargis_private.account_controls(user_id,suspended,reason) values('e1000000-0000-4000-8000-000000000002',true,'isolated test');
select extensions.throws_ok($q$select public.submit_business_rating('e2000000-0000-4000-8000-000000000001',3,'خدمة جيدة')$q$,'42501','account actions suspended','suspended rating denied');
select extensions.throws_ok($q$select * from public.admin_accounts('',0)$q$,'42501','not authorized','resident admin RPC denied');
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
insert into public.community_posts(id,author_id,kind,area_id,title,description,status) values('e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','request','n1','طلب اختبار','طلب معزول للاختبار','approved');
insert into public.request_replies(id,post_id,business_id,message) values('e4000000-0000-4000-8000-000000000001','e3000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000001','رد صالح للاختبار');
update public.community_posts set expires_at=now()-interval '1 second' where id='e3000000-0000-4000-8000-000000000001';
select extensions.throws_ok($q$update public.request_replies set status='approved' where id='e4000000-0000-4000-8000-000000000001'$q$,'23514','request no longer active','expired reply approval denied');
select extensions.is((select count(*) from public.account_notices where entity_id='e3000000-0000-4000-8000-000000000001' and entity_type='reply_received'),0::bigint,'no expired reply notice');
select extensions.ok(not has_function_privilege('anon','public.submit_business_rating(uuid,integer,text)','EXECUTE'),'anonymous rating denied');
select extensions.ok(not has_function_privilege('anon','public.admin_accounts(text,integer)','EXECUTE'),'anonymous admin RPC denied');
select * from extensions.finish(true);
rollback;
select '12 pgTAP assertions passed; fixture transaction rolled back' as result;