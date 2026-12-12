-- ONLY invoked on the disposable SQL rehearsal database. Auth is a narrow local stub.
\set ON_ERROR_STOP on
begin;
do $$ begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and (not c.relrowsecurity or has_any_column_privilege('anon',c.oid,'INSERT') or has_any_column_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE'))) then raise exception 'public RLS or anon write grant violation'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef) then raise exception 'unexpected public security definer'; end if;
 if (select count(*) from public.business_subcategories)<>33 then raise exception 'subcategory seed mismatch'; end if;
end $$;
-- Local fixtures only; no real accounts, no valid contact destination used.
insert into auth.users(id,email,email_confirmed_at) values
('00000000-0000-4000-8000-000000000001','owner@example.invalid',now()),
('00000000-0000-4000-8000-000000000002','merchant@example.invalid',now()),
('00000000-0000-4000-8000-000000000003','resident@example.invalid',now());
insert into nargis_private.owner_invitation(email) values('owner@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ begin if public.claim_first_admin() then raise exception 'non-invited resident claimed admin'; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin if not public.claim_first_admin() then raise exception 'invited fixture could not claim admin'; end if; if public.claim_first_admin() then raise exception 'invitation reused'; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
insert into public.businesses(name,description,category_id,area_id,public_phone,contact_consent) values('Fixture shop','Isolated test only','shops','n1','01000000000',true);
do $$ begin
 begin
  update public.businesses set status='approved' where name='Fixture shop';
  if found then raise exception 'merchant self-approved'; end if;
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ begin if exists(select 1 from public.businesses where name='Fixture shop') then raise exception 'pending business visible to other resident'; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
update public.businesses set status='approved' where name='Fixture shop';
do $$ begin if not exists(select 1 from public.businesses where name='Fixture shop' and status='approved') then raise exception 'admin approval failed'; end if; end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin if not exists(select 1 from public.businesses where name='Fixture shop' and status='approved') then raise exception 'approved business hidden from guest'; end if; end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ begin
 begin
  insert into public.community_posts(kind,area_id,title,description,contact_phone,contact_consent) values('lost','n1','Fixture lost','Isolated test only','01000000000',false);
  raise exception 'phone accepted without consent';
 exception when check_violation then if SQLERRM <> 'public phone consent required' then raise; end if; end;
end $$;
-- Every approved V1 post type must accept omitted optional fields.
insert into public.community_posts(kind,area_id,title,description,source)
select k,'n1','Fixture '||k,'Isolated test only',case when k='news' then 'Isolated source' else null end
from unnest(array['request','urgent_service','news','lost','found','used','job','initiative']) k;
insert into public.community_posts(kind,area_id,title,description,price,contact_phone,contact_consent)
values('used','n1','Fixture valid optional fields','Isolated test only',25,'01000000000',true);
do $$ declare actual text; begin
 if (select count(*) from public.community_posts where title like 'Fixture %')<>9 then raise exception 'optional-field fixture count mismatch'; end if;
 begin
  insert into public.community_posts(kind,area_id,title,description,price) values('request','n1','Invalid price kind','Isolated test only',10);
  raise exception 'price accepted on request';
 exception when check_violation then get stacked diagnostics actual=CONSTRAINT_NAME; if actual<>'community_posts_check' then raise; end if; end;
 begin
  insert into public.community_posts(kind,area_id,title,description,price) values('used','n1','Invalid negative price','Isolated test only',-1);
  raise exception 'negative price accepted';
 exception when check_violation then get stacked diagnostics actual=CONSTRAINT_NAME; if actual<>'community_posts_check' then raise; end if; end;
 begin
  insert into public.community_posts(kind,area_id,title,description,contact_phone,contact_consent) values('request','n1','Invalid phone kind','Isolated test only','01000000000',true);
  raise exception 'phone accepted on request';
 exception when check_violation then get stacked diagnostics actual=CONSTRAINT_NAME; if actual<>'community_posts_check1' then raise; end if; end;
 begin
  insert into public.community_posts(kind,area_id,title,description,contact_phone,contact_consent) values('lost','n1','Invalid phone format','Isolated test only','123',true);
  raise exception 'invalid phone accepted';
 exception when check_violation then get stacked diagnostics actual=CONSTRAINT_NAME; if actual<>'community_posts_check1' then raise; end if; end;
 begin
  insert into public.community_posts(kind,area_id,title,description) values('news','n1','Missing news source','Isolated test only');
  raise exception 'news accepted without source';
 exception when check_violation then get stacked diagnostics actual=CONSTRAINT_NAME; if actual<>'community_posts_check2' then raise; end if; end;
end $$;
\echo PASS: eight post kinds, optional fields, price/phone restrictions and news source
do $$ declare p public.community_posts%rowtype; begin
 select * into p from public.community_posts where title='Fixture request';
 if not found or p.expires_at<>now()+interval '7 days' then raise exception 'request lifetime mismatch'; end if;
 if not public.change_post_lifecycle(p.id,'close',p.review_revision) then raise exception 'close failed'; end if;
 select cp.* into p from public.community_posts cp where cp.id=p.id;
 if not p.closed or not public.change_post_lifecycle(p.id,'renew',p.review_revision) then raise exception 'renew failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ begin if not public.set_account_control('00000000-0000-4000-8000-000000000003',true,'isolated restriction fixture',0) then raise exception 'restriction failed'; end if; end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ begin
 begin
  insert into public.community_posts(kind,area_id,title,description) values('request','n1','Blocked fixture','Isolated test only');
  raise exception 'restricted actor wrote a post';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
\echo PASS: isolated roles, first-admin, moderation, consent, lifetime, close/renew and restriction smoke
