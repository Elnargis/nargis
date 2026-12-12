begin;
do $test$
declare o uuid:=gen_random_uuid(); plan json; ms numeric;
begin
 insert into auth.users(id,email,email_confirmed_at) values(o,o||'@example.invalid',now());
 insert into public.businesses(owner_id,name,description,category_id,area_id,public_phone,contact_consent,status)
 select o,'نشاط اختبار أداء '||i,'وصف اختبار معزول','shops',case when i%2=0 then 'n1' else 'n2' end,'01012345678',true,'approved' from generate_series(1,500) i;
 insert into public.community_posts(author_id,kind,area_id,title,description,status)
 select o,'request','n1','طلب اختبار أداء '||i,'وصف اختبار معزول','approved' from generate_series(1,500) i;
 execute 'explain (analyze,buffers,format json) select id,name,area_id,category_id from public.businesses where status=''approved'' and not paused and area_id=''n1'' order by created_at desc,id asc limit 25' into plan;
 ms:=(plan->0->>'Execution Time')::numeric;
 if ms>100 or (plan->0->'Plan'->>'Actual Rows')::integer<>25 then raise exception 'directory benchmark failed: %',ms;end if;
 execute 'explain (analyze,buffers,format json) select id,title,created_at from public.community_posts where status=''approved'' and not closed and expires_at>now() order by created_at desc,id asc limit 25' into plan;
 ms:=(plan->0->>'Execution Time')::numeric;
 if ms>100 or (plan->0->'Plan'->>'Actual Rows')::integer<>25 then raise exception 'community benchmark failed: %',ms;end if;
end $test$;
rollback;
select '500 businesses + 500 posts; both limited queries returned 25 rows and executed under 100 ms; all rows rolled back' result;