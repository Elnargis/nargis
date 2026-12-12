\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema nargis_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table auth.identities(user_id uuid references auth.users(id),provider text);
create table public.admin_members(user_id uuid primary key references auth.users(id),created_at timestamptz default now());
create table public.profiles(id uuid primary key references auth.users(id),display_name text);
create table nargis_private.owner_invitation(singleton boolean primary key,email text,claimed_by uuid references auth.users(id),claimed_at timestamptz);
create table nargis_private.account_controls(user_id uuid primary key,suspended boolean);
grant usage on schema auth,nargis_private to authenticated;
insert into auth.users values
 ('10000000-0000-4000-8000-000000000001','abdelrahmanalaaegy@gmail.com',now()),
 ('10000000-0000-4000-8000-000000000002','qa-admin@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000003','qa-resident@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000004','qa-no-google@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000005','qa-suspended@example.invalid',now());
insert into auth.identities select id,'google' from auth.users where email<>'qa-no-google@example.invalid';
insert into nargis_private.owner_invitation values(true,'abdelrahmanalaaegy@gmail.com','10000000-0000-4000-8000-000000000001',now());
insert into public.admin_members(user_id) values('10000000-0000-4000-8000-000000000001');
insert into nargis_private.account_controls values('10000000-0000-4000-8000-000000000005',true);
\ir 001_admin_access_candidate.sql
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin
 if public.v5_admin_access_status()<>'none' then raise exception 'unexpected initial status'; end if;
 if public.v5_request_admin()<>'pending' then raise exception 'request failed'; end if;
 if public.v5_request_admin()<>'pending' then raise exception 'duplicate request'; end if;
 begin perform public.v5_decide_admin('10000000-0000-4000-8000-000000000002','approve',null,1); raise exception 'self approval accepted'; exception when insufficient_privilege then null; end;
 begin perform public.v5_admin_access_list(0); raise exception 'request list leaked'; exception when insufficient_privilege then null; end;
 begin insert into public.admin_members(user_id) values('10000000-0000-4000-8000-000000000002'); raise exception 'direct grant accepted'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',false);
do $$begin if public.v5_request_admin()<>'pending' then raise exception 'second request failed'; end if; end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',false);
do $$begin begin perform public.v5_request_admin(); raise exception 'non Google accepted'; exception when insufficient_privilege then null; end; end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',false);
do $$begin begin perform public.v5_request_admin(); raise exception 'suspended account accepted'; exception when insufficient_privilege then null; end; end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin
 if public.v5_admin_access_status()<>'super_admin' then raise exception 'owner not recognized'; end if;
 if (select count(*) from public.v5_admin_access_list(0))<>2 then raise exception 'unexpected list'; end if;
 if not public.v5_decide_admin('10000000-0000-4000-8000-000000000002','approve',null,1) then raise exception 'approval failed'; end if;
 if public.v5_decide_admin('10000000-0000-4000-8000-000000000002','approve',null,1) then raise exception 'stale revision accepted'; end if;
 begin perform public.v5_decide_admin('10000000-0000-4000-8000-000000000001','revoke','not allowed',1); raise exception 'owner removal accepted'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin
 if public.v5_admin_access_status()<>'admin' then raise exception 'grant not effective'; end if;
 begin perform public.v5_decide_admin('10000000-0000-4000-8000-000000000003','approve',null,1); raise exception 'ordinary admin grants access'; exception when insufficient_privilege then null; end;
 begin perform public.v5_decide_admin('10000000-0000-4000-8000-000000000002','revoke','not allowed',2); raise exception 'ordinary admin revokes access'; exception when insufficient_privilege then null; end;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
do $$begin
 if not public.v5_decide_admin('10000000-0000-4000-8000-000000000002','revoke','access removed',2) then raise exception 'revoke failed'; end if;
 if not public.v5_decide_admin('10000000-0000-4000-8000-000000000003','reject','request declined',1) then raise exception 'reject failed'; end if;
end$$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
do $$begin
 if public.v5_admin_access_status()<>'revoked' then raise exception 'revoked status wrong'; end if;
 if public.v5_request_admin()<>'revoked' then raise exception 'cooldown ignored'; end if;
end$$;
reset role;
do $$begin
 if (select count(*) from public.admin_members)<>1 then raise exception 'unexpected admin membership'; end if;
 if (select count(*) from nargis_private.admin_access_audit_v5)<>5 then raise exception 'audit count wrong'; end if;
 if has_function_privilege('anon','public.v5_request_admin()','execute') then raise exception 'anon rpc available'; end if;
 if has_table_privilege('authenticated','nargis_private.admin_access_requests_v5','select') then raise exception 'private requests exposed'; end if;
end$$;
rollback;
\echo 'PASS V5 admin request, approval, rejection, revocation, owner protection, role denial, cooldown and audit'
