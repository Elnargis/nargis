-- Recovered V5 admin-access baseline, promoted from the accepted candidate and applied before dependent migrations.
-- The existing owner invitation is the sole authority for the super-admin.
create table if not exists nargis_private.admin_access_requests_v5 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 state text not null check (state in ('pending','approved','rejected','revoked')),
 requested_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id) on delete set null,
 reason text,
 revision bigint not null default 1 check(revision>0)
);
create table if not exists nargis_private.admin_access_audit_v5 (
 id bigint generated always as identity primary key,
 user_id uuid not null, actor_id uuid not null,
 action text not null check(action in ('request','approve','reject','revoke')),
 reason text, occurred_at timestamptz not null default now()
);
alter table nargis_private.admin_access_requests_v5 enable row level security;
alter table nargis_private.admin_access_audit_v5 enable row level security;
revoke all on nargis_private.admin_access_requests_v5,nargis_private.admin_access_audit_v5 from public,anon,authenticated;

create or replace function nargis_private.v5_verified_google(p_uid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
 select exists(select 1 from auth.users u where u.id=p_uid and u.email_confirmed_at is not null
 and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
 and not exists(select 1 from nargis_private.account_controls c where c.user_id=u.id and c.suspended))
$$;
create or replace function nargis_private.v5_is_super_admin() returns boolean
language sql stable security definer set search_path to '' as $$
 select exists(select 1 from nargis_private.owner_invitation i
 join auth.users u on u.id=i.claimed_by join public.admin_members a on a.user_id=u.id
 where i.singleton and i.claimed_at is not null and u.id=auth.uid()
 and lower(u.email)=i.email and i.email='abdelrahmanalaaegy@gmail.com'
 and nargis_private.v5_verified_google(u.id))
$$;
create or replace function nargis_private.v5_admin_access_status() returns text
language plpgsql stable security definer set search_path to '' as $$
declare uid uuid:=auth.uid(); st text;
begin
 if uid is null then return 'anonymous'; end if;
 if not nargis_private.v5_verified_google(uid) then return 'unverified'; end if;
 if nargis_private.v5_is_super_admin() then return 'super_admin'; end if;
 if exists(select 1 from nargis_private.owner_invitation i join auth.users u on lower(u.email)=i.email where i.singleton and i.claimed_at is null and u.id=uid and i.email='abdelrahmanalaaegy@gmail.com') then return 'owner_invited'; end if;
 if exists(select 1 from public.admin_members a where a.user_id=uid) then return 'admin'; end if;
 select state into st from nargis_private.admin_access_requests_v5 where user_id=uid;
 return coalesce(st,'none');
end $$;
create or replace function nargis_private.v5_request_admin() returns text
language plpgsql security definer set search_path to '' as $$
declare uid uuid:=auth.uid(); st text; last_decision timestamptz;
begin
 if uid is null or not nargis_private.v5_verified_google(uid) then raise exception 'verified active Google account required' using errcode='42501'; end if;
 perform 1 from nargis_private.owner_invitation where singleton for update;
 if not found then raise exception 'owner unavailable' using errcode='42501'; end if;
 if exists(select 1 from nargis_private.owner_invitation where singleton and claimed_by=uid) then return nargis_private.v5_admin_access_status(); end if;
 if exists(select 1 from public.admin_members a where a.user_id=uid) then return 'admin'; end if;
 select state,decided_at into st,last_decision from nargis_private.admin_access_requests_v5 where user_id=uid for update;
 if st='pending' then return 'pending'; end if;
 if last_decision>now()-interval '24 hours' then return st; end if;
 insert into nargis_private.admin_access_requests_v5(user_id,state) values(uid,'pending')
 on conflict(user_id) do update set state='pending',requested_at=now(),decided_at=null,decided_by=null,reason=null,revision=admin_access_requests_v5.revision+1;
 insert into nargis_private.admin_access_audit_v5(user_id,actor_id,action) values(uid,uid,'request');
 return 'pending';
end $$;
create or replace function nargis_private.v5_admin_access_list(p_offset integer default 0)
returns table(user_id uuid,email text,display_name text,state text,revision bigint,requested_at timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
 if not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 return query select r.user_id,u.email::text,p.display_name,r.state,r.revision,r.requested_at
 from nargis_private.admin_access_requests_v5 r join auth.users u on u.id=r.user_id
 left join public.profiles p on p.id=r.user_id
 order by (r.state='pending') desc,r.requested_at desc,r.user_id
 limit 100 offset greatest(0,coalesce(p_offset,0));
end $$;
create or replace function nargis_private.v5_decide_admin(p_user uuid,p_action text,p_reason text,p_revision bigint) returns boolean
language plpgsql security definer set search_path to '' as $$
declare uid uuid:=auth.uid(); owner_uid uuid; r nargis_private.admin_access_requests_v5%rowtype; target_state text;
begin
 if not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 select claimed_by into owner_uid from nargis_private.owner_invitation where singleton for update;
 if not nargis_private.v5_is_super_admin() or p_user is null or p_user=owner_uid or p_user=uid then
 raise exception 'protected owner' using errcode='42501'; end if;
 if p_action is null or p_action not in ('approve','reject','revoke') or p_revision is null or p_revision<1 then raise exception 'invalid decision' using errcode='22023'; end if;
 if p_action in ('reject','revoke') and char_length(btrim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'reason required' using errcode='22023'; end if;
 select * into r from nargis_private.admin_access_requests_v5 where user_id=p_user for update;
 if not found or r.revision<>p_revision then return false; end if;
 if p_action in ('approve','reject') and r.state<>'pending' then return false; end if;
 if p_action='approve' then
  if not nargis_private.v5_verified_google(p_user) then raise exception 'target not eligible' using errcode='42501'; end if;
  insert into public.admin_members(user_id) values(p_user) on conflict do nothing; target_state:='approved';
 elsif p_action='reject' then
  if exists(select 1 from public.admin_members where user_id=p_user) then return false; end if;
  target_state:='rejected';
 else
  if r.state<>'approved' then return false; end if;
  delete from public.admin_members where user_id=p_user; target_state:='revoked';
 end if;
 update nargis_private.admin_access_requests_v5 set state=target_state,decided_at=now(),decided_by=uid,
 reason=case when p_action='approve' then null else btrim(p_reason) end,revision=revision+1 where user_id=p_user;
 insert into nargis_private.admin_access_audit_v5(user_id,actor_id,action,reason) values(p_user,uid,p_action,case when p_action='approve' then null else btrim(p_reason) end);
 return true;
end $$;

-- Public entry points are invokers; privileged implementation stays in non-exposed schema.
create or replace function public.v5_admin_access_status() returns text language sql stable set search_path to '' as $$ select nargis_private.v5_admin_access_status() $$;
create or replace function public.v5_request_admin() returns text language sql set search_path to '' as $$ select nargis_private.v5_request_admin() $$;
create or replace function public.v5_admin_access_list(p_offset integer default 0) returns table(user_id uuid,email text,display_name text,state text,revision bigint,requested_at timestamptz)
language sql stable set search_path to '' as $$ select * from nargis_private.v5_admin_access_list(p_offset) $$;
create or replace function public.v5_decide_admin(p_user uuid,p_action text,p_reason text,p_revision bigint) returns boolean language sql set search_path to '' as $$ select nargis_private.v5_decide_admin(p_user,p_action,p_reason,p_revision) $$;
revoke all on function nargis_private.v5_verified_google(uuid),nargis_private.v5_is_super_admin(),nargis_private.v5_admin_access_status(),nargis_private.v5_request_admin(),nargis_private.v5_admin_access_list(integer),nargis_private.v5_decide_admin(uuid,text,text,bigint) from public,anon,authenticated;
revoke all on function public.v5_admin_access_status(),public.v5_request_admin(),public.v5_admin_access_list(integer),public.v5_decide_admin(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.v5_admin_access_status(),nargis_private.v5_request_admin(),nargis_private.v5_admin_access_list(integer),nargis_private.v5_decide_admin(uuid,text,text,bigint) to authenticated;
grant execute on function public.v5_admin_access_status(),public.v5_request_admin(),public.v5_admin_access_list(integer),public.v5_decide_admin(uuid,text,text,bigint) to authenticated;


-- Fail closed if a pre-existing relation has drifted from the recovered contract.
do $$
declare
  requests regclass := to_regclass('nargis_private.admin_access_requests_v5');
  audit_log regclass := to_regclass('nargis_private.admin_access_audit_v5');
begin
  if requests is null or audit_log is null then
    raise exception 'V5 admin access baseline relations were not created';
  end if;

  if not exists (
    select 1 from pg_attribute
    where attrelid=requests and attname='user_id' and atttypid='uuid'::regtype
      and attnotnull and not attisdropped
  ) or not exists (
    select 1 from pg_attribute
    where attrelid=requests and attname='state' and atttypid='text'::regtype
      and attnotnull and not attisdropped
  ) or not exists (
    select 1 from pg_attribute
    where attrelid=requests and attname='revision' and atttypid='int8'::regtype
      and attnotnull and not attisdropped
  ) then
    raise exception 'admin_access_requests_v5 column contract mismatch';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid=requests and contype='p'
      and pg_get_constraintdef(oid)='PRIMARY KEY (user_id)'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid=requests and contype='f'
      and confrelid='auth.users'::regclass and confdeltype='c'
      and pg_get_constraintdef(oid) like 'FOREIGN KEY (user_id)%'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid=requests and contype='f'
      and confrelid='auth.users'::regclass and confdeltype='n'
      and pg_get_constraintdef(oid) like 'FOREIGN KEY (decided_by)%'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid=requests and contype='c'
      and pg_get_constraintdef(oid) like '%pending%approved%rejected%revoked%'
  ) or not exists (
    select 1 from pg_constraint
    where conrelid=requests and contype='c'
      and pg_get_constraintdef(oid) like '%revision > 0%'
  ) then
    raise exception 'admin_access_requests_v5 constraint contract mismatch';
  end if;

  if not (select relrowsecurity from pg_class where oid=requests)
     or not (select relrowsecurity from pg_class where oid=audit_log) then
    raise exception 'V5 admin access tables must have row level security enabled';
  end if;

  if has_table_privilege('anon', requests, 'SELECT')
     or has_table_privilege('authenticated', requests, 'SELECT')
     or has_table_privilege('anon', audit_log, 'SELECT')
     or has_table_privilege('authenticated', audit_log, 'SELECT') then
    raise exception 'V5 admin access tables must not be directly readable';
  end if;
end
$$;
