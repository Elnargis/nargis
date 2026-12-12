insert into auth.users(id) values
 ('10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002'),
 ('10000000-0000-4000-8000-000000000003'),
 ('10000000-0000-4000-8000-000000000004');
insert into public.profiles(id,area_id) values
 ('10000000-0000-4000-8000-000000000001','n1'),
 ('10000000-0000-4000-8000-000000000002','n2');
insert into public.businesses(id,owner_id,area_id,category_id,name,status,paused) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','n1','food','مصدر بحث','approved',false),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','n2','food','مصدر بعيد','approved',false);
insert into public.catalog_items(id,business_id,name,status,available) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','بيتزا','approved',true);
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ begin
 if not public.record_personal_search_interest_v1(array['restaurant'],'business','20000000-0000-4000-8000-000000000001') then raise exception 'valid resident interaction was rejected'; end if;
 if public.record_personal_search_interest_v1(array['restaurant'],'business','20000000-0000-4000-8000-000000000001') then raise exception 'same-day duplicate interaction was accepted'; end if;
 if public.record_personal_search_interest_v1(array['restaurant'],'business','20000000-0000-4000-8000-000000000002') then raise exception 'cross-area interaction was accepted'; end if;
 if public.record_personal_search_interest_v1(array['electrician'],'business','20000000-0000-4000-8000-000000000001') then raise exception 'topic/category mismatch was accepted'; end if;
 if not public.record_personal_search_interest_v1(array['restaurant'],'catalog_item','30000000-0000-4000-8000-000000000001') then raise exception 'distinct catalog-item interaction was rejected'; end if;
end $$;

insert into public.businesses(id,owner_id,area_id,category_id,name,status,paused) values
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004','n1','food','نشاط جديد 1','approved',false);
insert into public.offers(id,business_id,title,status,starts_at,ends_at) values
 ('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','عرض جديد','approved',now()-interval '1 minute',now()+interval '1 day');
insert into public.businesses(id,owner_id,area_id,category_id,name,status,paused) values
 ('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000004','n1','food','نشاط جديد 2','approved',false),
 ('20000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000004','n1','food','نشاط جديد 3','approved',false),
 ('20000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000004','n1','food','نشاط جديد 4','approved',false);
do $ declare n integer; v_invalid boolean; v_leak boolean; v_preferences boolean; begin
 select count(*) into n from public.personal_interest_notifications_v1 where recipient_id='10000000-0000-4000-8000-000000000001';
 if n<>3 then raise exception 'expected daily cap of 3, got %',n; end if;
 select exists(select 1 from public.personal_interest_notifications_v1 where recipient_id='10000000-0000-4000-8000-000000000001' and destination !~ '^#(store|listing/offer)/[0-9a-f-]{36}
-- The same event cannot be re-created by re-approving the same business.
update public.businesses set status='pending' where id='20000000-0000-4000-8000-000000000003';
update public.businesses set status='approved' where id='20000000-0000-4000-8000-000000000003';
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1 where recipient_id='10000000-0000-4000-8000-000000000001';
 if n<>3 then raise exception 'event deduplication failed'; end if;
 if has_table_privilege('authenticated','public.personal_interest_notifications_v1','INSERT') then raise exception 'authenticated role can insert notifications directly'; end if;
 if has_table_privilege('authenticated','nargis_growth_private.personal_search_signals_v1','SELECT') then raise exception 'private signal table is readable by clients'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1;
 if n<>0 then raise exception 'RLS exposed another resident notifications'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1;
 if n<>3 then raise exception 'owner cannot read own notifications'; end if;
end $$;
reset role;
) into v_invalid;
 if v_invalid then raise exception 'invalid deep link stored'; end if;
 select exists(select 1 from public.personal_interest_notifications_v1 where recipient_id='10000000-0000-4000-8000-000000000002') into v_leak;
 if v_leak then raise exception 'notification leaked across users'; end if;
 select exists(select 1 from information_schema.tables where table_schema='public' and table_name='notice_preferences_v2') into v_preferences;
 if v_preferences then raise exception 'fixture unexpectedly has marketing preferences'; end if;
end $;
-- The same event cannot be re-created by re-approving the same business.
update public.businesses set status='pending' where id='20000000-0000-4000-8000-000000000003';
update public.businesses set status='approved' where id='20000000-0000-4000-8000-000000000003';
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1 where recipient_id='10000000-0000-4000-8000-000000000001';
 if n<>3 then raise exception 'event deduplication failed'; end if;
 if has_table_privilege('authenticated','public.personal_interest_notifications_v1','INSERT') then raise exception 'authenticated role can insert notifications directly'; end if;
 if has_table_privilege('authenticated','nargis_growth_private.personal_search_signals_v1','SELECT') then raise exception 'private signal table is readable by clients'; end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1;
 if n<>0 then raise exception 'RLS exposed another resident notifications'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$ declare n integer; begin
 select count(*) into n from public.personal_interest_notifications_v1;
 if n<>3 then raise exception 'owner cannot read own notifications'; end if;
end $$;
reset role;
