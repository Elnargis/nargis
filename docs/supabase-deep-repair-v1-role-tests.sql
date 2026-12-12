begin;
insert into auth.users(id,email,email_confirmed_at) values
('e1000000-0000-4000-8000-000000000001','deep-test-owner@example.invalid',now()),
('e1000000-0000-4000-8000-000000000002','deep-test-resident@example.invalid',now()),
('e1000000-0000-4000-8000-000000000003','deep-test-admin@example.invalid',now());
insert into public.admin_members(user_id) values('e1000000-0000-4000-8000-000000000003');
insert into public.businesses(id,owner_id,name,description,category_id,area_id,public_phone,contact_consent,status) values
('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','نشاط اختبار منشور','وصف اختبار معزول','shops','n1','01012345678',true,'approved'),
('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000001','نشاط اختبار معلق','وصف اختبار معزول','shops','n1','01012345678',true,'pending');
set local role anon;
do $$begin if (select count(*) from public.businesses where id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002'))<>1 then raise exception 'anonymous visibility wrong';end if; if has_function_privilege(current_user,'public.admin_accounts(text,integer)','EXECUTE') then raise exception 'anon admin privilege'; end if; end$$;
reset role;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$declare n integer;begin
if (select count(*) from public.businesses where id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002'))<>1 then raise exception 'resident visibility wrong';end if;
update public.businesses set description='تعديل غير مسموح' where id='e2000000-0000-4000-8000-000000000001';get diagnostics n=row_count;if n<>0 then raise exception 'resident modified foreign business';end if;
if not public.submit_business_rating('e2000000-0000-4000-8000-000000000001',5,'خدمة ممتازة') then raise exception 'rating failed';end if;
begin perform public.admin_accounts('',0);raise exception 'resident admin RPC allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$declare n integer;begin
if (select count(*) from public.businesses where id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002'))<>2 then raise exception 'owner visibility wrong';end if;
if (select count(*) from public.business_rating_feedback('e2000000-0000-4000-8000-000000000001',0))<>1 then raise exception 'owner rating visibility wrong';end if;
update public.businesses set description='تعديل صالح للاختبار' where id='e2000000-0000-4000-8000-000000000002';get diagnostics n=row_count;if n<>1 then raise exception 'owner update failed';end if;
end$$;
reset role;
select set_config('request.jwt.claim.sub','e1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$declare n integer;begin
if (select count(*) from public.businesses where id in ('e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002'))<>2 then raise exception 'admin visibility wrong';end if;
update public.businesses set status='approved' where id='e2000000-0000-4000-8000-000000000002';get diagnostics n=row_count;if n<>1 then raise exception 'admin approval failed';end if;
if not exists(select 1 from public.admin_accounts('deep-test-resident@example.invalid',0)) then raise exception 'admin RPC failed';end if;
end$$;
reset role;
rollback;
select '12 role assertions passed; fixture transaction rolled back' as result;