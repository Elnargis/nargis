\set ON_ERROR_STOP on
\ir ../supabase/v5/007_v10_remaining_integration.sql
\ir ../supabase/v5/008_quality_feedback.sql
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('20000000-0000-4000-8000-000000000001','quality-admin@example.invalid',now()),
 ('20000000-0000-4000-8000-000000000002','quality-owner@example.invalid',now()),
 ('20000000-0000-4000-8000-000000000003','quality-resident@example.invalid',now()),
 ('20000000-0000-4000-8000-000000000004','quality-outsider@example.invalid',now()),
 ('20000000-0000-4000-8000-000000000005','quality-resident2@example.invalid',now());
insert into public.admin_members(user_id) values('20000000-0000-4000-8000-000000000001');
insert into public.businesses(id,owner_id,name,description,category_id,area_id,public_phone,contact_consent,status)
values('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000002','نشاط جودة اختباري','وصف نشاط اختباري','shops','n1','01012345678',true,'approved');
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',false);
select public.submit_business_rating('20000000-0000-4000-8000-000000000010',5,'');
do $$begin
 begin perform public.submit_business_rating('20000000-0000-4000-8000-000000000010',4,'تقييم مكرر'); raise exception 'duplicate rating was accepted';
 exception when unique_violation then null; end;
end$$;
do $$begin
 if exists(select 1 from public.business_rating_public_comments('20000000-0000-4000-8000-000000000010',20)) then raise exception 'private review leaked publicly'; end if;
end$$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',false);
do $$begin
 if not exists(select 1 from public.business_rating_feedback('20000000-0000-4000-8000-000000000010',0) where reviewer_id='20000000-0000-4000-8000-000000000003' and stars=5 and reason='') then raise exception 'owner cannot read complete private feedback'; end if;
end$$;
select public.reply_business_rating('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000003','شكرًا لملاحظتك، نعمل على التحسين.');
do $$begin
 begin perform public.reply_business_rating('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000003','محاولة تعديل الرد'); raise exception 'second owner reply accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
 if (select count(*) from public.moderation_audit where entity_type='business_rating_reply')<>1 then raise exception 'owner reply audit missing or duplicated'; end if;
 perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',false);
end$$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000005',false);
select public.submit_business_rating('20000000-0000-4000-8000-000000000010',4,'الخدمة تحتاج إلى تحسين سرعة التنفيذ');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
do $$begin
 if (select count(*) from public.business_rating_feedback(null,0))<>2 then raise exception 'admin cannot read all private quality feedback'; end if;
end$$;
select public.moderate_business_rating('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000005','approved');
do $$begin
 if (select count(*) from public.business_rating_public_comments('20000000-0000-4000-8000-000000000010',20))<>1 then raise exception 'approved comment not public'; end if;
 if exists(select 1 from public.business_rating_public_comments('20000000-0000-4000-8000-000000000010',20) where comment ilike '%quality-resident%') then raise exception 'reviewer identity leaked'; end if;
 if (select count(*) from public.moderation_audit where entity_type='business_rating')<>1 then raise exception 'moderation audit missing or duplicated'; end if;
end$$;
reset role;
set role anon;
do $$begin
 if (select count(*) from public.business_rating_public_comments('20000000-0000-4000-8000-000000000010',20))<>1 then raise exception 'approved public comment not visible to anon'; end if;
 begin perform public.reply_business_rating('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000005','anonymous reply'); raise exception 'anonymous reply was allowed';
 exception when insufficient_privilege then null; end;
 begin perform public.moderate_business_rating('20000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000005','rejected'); raise exception 'anonymous moderation was allowed';
 exception when insufficient_privilege then null; end;
end$$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',false);
do $$begin
 begin perform * from public.business_rating_feedback('20000000-0000-4000-8000-000000000010',0); raise exception 'outsider read private feedback';
 exception when insufficient_privilege then null; end;
end$$;
reset role;
rollback;
\echo 'PASS quality feedback: optional rating, duplicate denial, private-by-default comment, owner immutable reply, admin-only publication, outsider isolation'
