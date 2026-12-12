-- NARGIS SUPER ADMIN CONTROL V1. Staging-first; reversible actions only.
alter table nargis_private.account_controls
 add column if not exists suspended_until timestamptz,
 add column if not exists deleted_at timestamptz,
 add column if not exists deleted_reason text;
alter table public.businesses
 add column if not exists admin_paused boolean not null default false,
 add column if not exists admin_paused_until timestamptz,
 add column if not exists admin_pause_reason text,
 add column if not exists admin_deleted_at timestamptz,
 add column if not exists admin_deleted_by uuid references auth.users(id) on delete set null,
 add column if not exists admin_deleted_reason text,
 add column if not exists admin_deleted_previous_status text,
 add column if not exists admin_deleted_previous_paused boolean,
 add column if not exists admin_deleted_previous_admin_paused boolean,
 add column if not exists admin_deleted_previous_admin_paused_until timestamptz;

create table if not exists nargis_private.admin_control_audit(
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 target_type text not null check(target_type in ('account','business','admin_role')),
 target_id uuid not null,
 action text not null check(action in ('account_suspend','account_unsuspend','account_soft_delete','account_restore','admin_grant','admin_revoke','business_pause','business_resume','business_soft_delete','business_restore')),
 reason text not null check(char_length(btrim(reason)) between 5 and 500),
 before_state jsonb not null default '{}'::jsonb,
 after_state jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists admin_control_audit_target_idx on nargis_private.admin_control_audit(target_type,target_id,created_at desc,id desc);
create index if not exists admin_control_audit_actor_idx on nargis_private.admin_control_audit(actor_id,created_at desc,id desc);
alter table nargis_private.admin_control_audit enable row level security;
revoke all on nargis_private.admin_control_audit from public,anon,authenticated;

create or replace function nargis_private.require_active_actor()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and exists(select 1 from nargis_private.account_controls c
   where c.user_id=auth.uid() and (c.deleted_at is not null or (c.suspended and (c.suspended_until is null or c.suspended_until>now())))) then
  raise exception 'account actions suspended' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function nargis_private.require_active_actor() from public,anon,authenticated;

create or replace function nargis_private.admin_accounts_control_v1(p_query text,p_offset integer)
returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,suspended_until timestamptz,deleted_at timestamptz,reason text,revision bigint,is_admin boolean,is_super_admin boolean,protected boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 or char_length(coalesce(p_query,''))>254 then raise exception 'invalid query' using errcode='22023'; end if;
 return query select u.id,u.email::text,p.display_name,(u.email_confirmed_at is not null),
  coalesce(c.suspended,false) and (c.suspended_until is null or c.suspended_until>now()),c.suspended_until,c.deleted_at,c.reason,coalesce(c.revision,0::bigint),
  (a.user_id is not null),nargis_private.v5_is_super_admin() and u.id=(select i.claimed_by from nargis_private.owner_invitation i where i.singleton),
  (a.user_id is not null or exists(select 1 from nargis_private.owner_invitation i where i.email=lower(u.email)))
 from auth.users u left join public.profiles p on p.id=u.id left join public.admin_members a on a.user_id=u.id
 left join nargis_private.account_controls c on c.user_id=u.id
 where coalesce(trim(p_query),'')='' or u.id::text=trim(p_query) or position(lower(trim(p_query)) in lower(coalesce(u.email,'')))>0 or position(lower(trim(p_query)) in lower(coalesce(p.display_name,'')))>0
 order by u.created_at desc,u.id desc limit 25 offset p_offset;
end $$;
revoke all on function nargis_private.admin_accounts_control_v1(text,integer) from public,anon,authenticated;
grant execute on function nargis_private.admin_accounts_control_v1(text,integer) to authenticated;
create or replace function public.admin_accounts_control_v1(p_query text,p_offset integer)
returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,suspended_until timestamptz,deleted_at timestamptz,reason text,revision bigint,is_admin boolean,is_super_admin boolean,protected boolean)
language sql stable security invoker set search_path='' as $$ select * from nargis_private.admin_accounts_control_v1(p_query,p_offset) $$;
revoke all on function public.admin_accounts_control_v1(text,integer) from public,anon,authenticated;
grant execute on function public.admin_accounts_control_v1(text,integer) to authenticated;

create or replace function nargis_private.set_account_control_v2(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint,p_suspended_until timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare target_email text; old_revision bigint; old_state boolean; old_until timestamptz;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() or p_suspended is null or p_revision is null or p_revision<0 or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500
  or (p_suspended and p_suspended_until is not null and p_suspended_until<=now()) or (not p_suspended and p_suspended_until is not null) then raise exception 'invalid decision' using errcode='22023'; end if;
 select lower(u.email) into target_email from auth.users u where u.id=p_user for update;
 if not found or exists(select 1 from public.admin_members a where a.user_id=p_user) or exists(select 1 from nargis_private.owner_invitation i where i.email=target_email or i.claimed_by=p_user) then raise exception 'protected account' using errcode='42501'; end if;
 select c.revision,c.suspended,c.suspended_until into old_revision,old_state,old_until from nargis_private.account_controls c where c.user_id=p_user for update;
 if coalesce(old_revision,0)<>p_revision or (coalesce(old_state,false)=p_suspended and old_until is not distinct from p_suspended_until) then return false; end if;
 insert into nargis_private.account_controls(user_id,suspended,suspended_until,reason,revision) values(p_user,p_suspended,p_suspended_until,btrim(p_reason),1)
 on conflict(user_id) do update set suspended=excluded.suspended,suspended_until=excluded.suspended_until,reason=excluded.reason,revision=nargis_private.account_controls.revision+1,changed_at=now();
 insert into nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 values(auth.uid(),'account',p_user,case when p_suspended then 'account_suspend' else 'account_unsuspend' end,btrim(p_reason),
 jsonb_build_object('suspended',coalesce(old_state,false),'suspended_until',old_until),jsonb_build_object('suspended',p_suspended,'suspended_until',p_suspended_until));
 return true;
end $$;
revoke all on function nargis_private.set_account_control_v2(uuid,boolean,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function nargis_private.set_account_control_v2(uuid,boolean,text,bigint,timestamptz) to authenticated;
create or replace function public.set_account_control_v2(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint,p_suspended_until timestamptz)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_account_control_v2(p_user,p_suspended,p_reason,p_revision,p_suspended_until) $$;
revoke all on function public.set_account_control_v2(uuid,boolean,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.set_account_control_v2(uuid,boolean,text,bigint,timestamptz) to authenticated;

create or replace function nargis_private.set_account_deleted_v1(p_user uuid,p_deleted boolean,p_reason text,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare target_email text; old_revision bigint; old_deleted timestamptz;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() or p_deleted is null or p_revision is null or p_revision<0 or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500 then raise exception 'invalid decision' using errcode='22023'; end if;
 select lower(u.email) into target_email from auth.users u where u.id=p_user for update;
 if not found or exists(select 1 from public.admin_members a where a.user_id=p_user) or exists(select 1 from nargis_private.owner_invitation i where i.email=target_email or i.claimed_by=p_user) then raise exception 'protected account' using errcode='42501'; end if;
 select c.revision,c.deleted_at into old_revision,old_deleted from nargis_private.account_controls c where c.user_id=p_user for update;
 if coalesce(old_revision,0)<>p_revision or (old_deleted is not null)=p_deleted then return false; end if;
 insert into nargis_private.account_controls(user_id,suspended,reason,revision,deleted_at,deleted_reason)
 values(p_user,false,btrim(p_reason),1,case when p_deleted then now() else null end,case when p_deleted then btrim(p_reason) else null end)
 on conflict(user_id) do update set deleted_at=case when p_deleted then now() else null end,deleted_reason=case when p_deleted then btrim(p_reason) else null end,
 reason=btrim(p_reason),revision=nargis_private.account_controls.revision+1,changed_at=now();
 insert into nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 values(auth.uid(),'account',p_user,case when p_deleted then 'account_soft_delete' else 'account_restore' end,btrim(p_reason),
 jsonb_build_object('deleted_at',old_deleted),jsonb_build_object('deleted_at',case when p_deleted then now() else null end));
 return true;
end $$;
revoke all on function nargis_private.set_account_deleted_v1(uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.set_account_deleted_v1(uuid,boolean,text,bigint) to authenticated;
create or replace function public.set_account_deleted_v1(p_user uuid,p_deleted boolean,p_reason text,p_revision bigint)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_account_deleted_v1(p_user,p_deleted,p_reason,p_revision) $$;
revoke all on function public.set_account_deleted_v1(uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function public.set_account_deleted_v1(uuid,boolean,text,bigint) to authenticated;

create or replace function nargis_private.set_account_control(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$ begin return nargis_private.set_account_control_v2(p_user,p_suspended,p_reason,p_revision,null); end $$;
revoke all on function nargis_private.set_account_control(uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.set_account_control(uuid,boolean,text,bigint) to authenticated;

create or replace function nargis_private.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare target_email text; owner_uid uuid; had_admin boolean; target_state text;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() or p_granted is null or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500 then raise exception 'invalid decision' using errcode='22023'; end if;
 select claimed_by into owner_uid from nargis_private.owner_invitation where singleton for update;
 select lower(email) into target_email from auth.users where id=p_user for update;
 if not found or p_user=owner_uid or exists(select 1 from nargis_private.owner_invitation where email=target_email) then raise exception 'protected account' using errcode='42501'; end if;
 if p_granted and not nargis_private.v5_verified_google(p_user) then raise exception 'target not eligible' using errcode='42501'; end if;
 select exists(select 1 from public.admin_members where user_id=p_user) into had_admin;
 if had_admin=p_granted then return false; end if;
 if p_granted then insert into public.admin_members(user_id) values(p_user) on conflict do nothing; target_state:='approved';
 else delete from public.admin_members where user_id=p_user; target_state:='revoked'; end if;
 insert into nargis_private.admin_access_requests_v5(user_id,state,requested_at,decided_at,decided_by,reason,revision)
 values(p_user,target_state,now(),now(),auth.uid(),case when p_granted then null else btrim(p_reason) end,1)
 on conflict(user_id) do update set state=excluded.state,decided_at=now(),decided_by=auth.uid(),reason=case when p_granted then null else btrim(p_reason) end,revision=nargis_private.admin_access_requests_v5.revision+1;
 insert into nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 values(auth.uid(),'admin_role',p_user,case when p_granted then 'admin_grant' else 'admin_revoke' end,btrim(p_reason),
 jsonb_build_object('is_admin',had_admin),jsonb_build_object('is_admin',p_granted));
 return true;
end $$;
revoke all on function nargis_private.set_admin_role_v1(uuid,boolean,text) from public,anon,authenticated;
grant execute on function nargis_private.set_admin_role_v1(uuid,boolean,text) to authenticated;
create or replace function public.set_admin_role_v1(p_user uuid,p_granted boolean,p_reason text)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_admin_role_v1(p_user,p_granted,p_reason) $$;
revoke all on function public.set_admin_role_v1(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.set_admin_role_v1(uuid,boolean,text) to authenticated;

create or replace function nargis_private.admin_businesses_control_v1(p_query text,p_offset integer)
returns table(business_id uuid,name text,owner_id uuid,owner_email text,status text,paused boolean,admin_paused boolean,admin_paused_until timestamptz,admin_pause_reason text,deleted_at timestamptz,deleted_reason text,review_revision bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 or char_length(coalesce(p_query,''))>254 then raise exception 'invalid query' using errcode='22023'; end if;
 return query select b.id,b.name,b.owner_id,u.email::text,b.status,b.paused,b.admin_paused,b.admin_paused_until,b.admin_pause_reason,b.admin_deleted_at,b.admin_deleted_reason,b.review_revision
 from public.businesses b join auth.users u on u.id=b.owner_id
 where coalesce(trim(p_query),'')='' or b.id::text=trim(p_query) or position(lower(trim(p_query)) in lower(b.name))>0 or position(lower(trim(p_query)) in lower(coalesce(u.email,'')))>0
 order by b.created_at desc,b.id desc limit 25 offset p_offset;
end $$;
revoke all on function nargis_private.admin_businesses_control_v1(text,integer) from public,anon,authenticated;
grant execute on function nargis_private.admin_businesses_control_v1(text,integer) to authenticated;
create or replace function public.admin_businesses_control_v1(p_query text,p_offset integer)
returns table(business_id uuid,name text,owner_id uuid,owner_email text,status text,paused boolean,admin_paused boolean,admin_paused_until timestamptz,admin_pause_reason text,deleted_at timestamptz,deleted_reason text,review_revision bigint)
language sql stable security invoker set search_path='' as $$ select * from nargis_private.admin_businesses_control_v1(p_query,p_offset) $$;
revoke all on function public.admin_businesses_control_v1(text,integer) from public,anon,authenticated;
grant execute on function public.admin_businesses_control_v1(text,integer) to authenticated;

create or replace function nargis_private.set_business_control_v1(p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; owner_uid uuid; next_status text;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_business is null or p_action not in ('pause','resume','delete','restore') or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500 or p_revision is null or p_revision<1 or (p_action='pause' and p_until is not null and p_until<=now()) then raise exception 'invalid decision' using errcode='22023'; end if;
 select * into b from public.businesses where id=p_business for update;
 if not found or b.review_revision<>p_revision then return false; end if;
 select owner_id into owner_uid from public.businesses where id=p_business;
 if exists(select 1 from nargis_private.owner_invitation i where i.claimed_by=owner_uid) then raise exception 'protected owner activity' using errcode='42501'; end if;
 if p_action='pause' then
  if b.admin_deleted_at is not null then raise exception 'business deleted' using errcode='42501'; end if;
  if b.admin_paused and b.admin_paused_until is not distinct from p_until then return false; end if;
  update public.businesses set admin_paused=true,admin_paused_until=p_until,admin_pause_reason=btrim(p_reason) where id=p_business;
 elsif p_action='resume' then
  if not b.admin_paused then return false; end if;
  update public.businesses set admin_paused=false,admin_paused_until=null,admin_pause_reason=null where id=p_business;
 elsif p_action='delete' then
  if b.admin_deleted_at is not null then return false; end if;
  update public.businesses set admin_deleted_at=now(),admin_deleted_by=auth.uid(),admin_deleted_reason=btrim(p_reason),
   admin_deleted_previous_status=b.status,admin_deleted_previous_paused=b.paused,admin_deleted_previous_admin_paused=b.admin_paused,
   admin_deleted_previous_admin_paused_until=b.admin_paused_until,status='suspended',paused=true,review_reason=btrim(p_reason) where id=p_business;
 elsif p_action='restore' then
  if b.admin_deleted_at is null then return false; end if;
  next_status:=coalesce(b.admin_deleted_previous_status,'pending');
  update public.businesses set status=next_status,paused=coalesce(b.admin_deleted_previous_paused,false),
   admin_paused=coalesce(b.admin_deleted_previous_admin_paused,false),admin_paused_until=b.admin_deleted_previous_admin_paused_until,
   admin_pause_reason=null,admin_deleted_at=null,admin_deleted_by=null,admin_deleted_reason=null,
   admin_deleted_previous_status=null,admin_deleted_previous_paused=null,admin_deleted_previous_admin_paused=null,
   admin_deleted_previous_admin_paused_until=null,review_reason=null where id=p_business;
 end if;
 insert into nargis_private.admin_control_audit(actor_id,target_type,target_id,action,reason,before_state,after_state)
 values(auth.uid(),'business',p_business,case p_action when 'pause' then 'business_pause' when 'resume' then 'business_resume' when 'delete' then 'business_soft_delete' else 'business_restore' end,
 btrim(p_reason),jsonb_build_object('status',b.status,'paused',b.paused,'admin_paused',b.admin_paused,'admin_paused_until',b.admin_paused_until,'deleted_at',b.admin_deleted_at),
 jsonb_build_object('status',case when p_action='delete' then 'suspended' when p_action='restore' then next_status else b.status end,
 'admin_paused',case when p_action='pause' then true when p_action='resume' then false when p_action='delete' then b.admin_paused else coalesce(b.admin_deleted_previous_admin_paused,false) end,
 'admin_paused_until',case when p_action='pause' then p_until when p_action='resume' then null else b.admin_paused_until end,
 'deleted_at',case when p_action='delete' then now() when p_action='restore' then null else b.admin_deleted_at end));
 return true;
end $$;
revoke all on function nargis_private.set_business_control_v1(uuid,text,text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function nargis_private.set_business_control_v1(uuid,text,text,timestamptz,bigint) to authenticated;
create or replace function public.set_business_control_v1(p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint)
returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_business_control_v1(p_business,p_action,p_reason,p_until,p_revision) $$;
revoke all on function public.set_business_control_v1(uuid,text,text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.set_business_control_v1(uuid,text,text,timestamptz,bigint) to authenticated;

create or replace function nargis_private.admin_control_audit_v1(p_offset integer,p_target_type text default null,p_target_id uuid default null)
returns table(id bigint,actor_id uuid,actor_email text,target_type text,target_id uuid,action text,reason text,before_state jsonb,after_state jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 then raise exception 'invalid offset' using errcode='22023'; end if;
 return query select a.id,a.actor_id,u.email::text,a.target_type,a.target_id,a.action,a.reason,a.before_state,a.after_state,a.created_at
 from nargis_private.admin_control_audit a left join auth.users u on u.id=a.actor_id
 where (p_target_type is null or a.target_type=p_target_type) and (p_target_id is null or a.target_id=p_target_id)
 order by a.created_at desc,a.id desc limit 50 offset p_offset;
end $$;
revoke all on function nargis_private.admin_control_audit_v1(integer,text,uuid) from public,anon,authenticated;
grant execute on function nargis_private.admin_control_audit_v1(integer,text,uuid) to authenticated;
create or replace function public.admin_control_audit_v1(p_offset integer,p_target_type text default null,p_target_id uuid default null)
returns table(id bigint,actor_id uuid,actor_email text,target_type text,target_id uuid,action text,reason text,before_state jsonb,after_state jsonb,created_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from nargis_private.admin_control_audit_v1(p_offset,p_target_type,p_target_id) $$;
revoke all on function public.admin_control_audit_v1(integer,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_control_audit_v1(integer,text,uuid) to authenticated;

drop policy if exists businesses_public_read on public.businesses;
create policy businesses_public_read on public.businesses for select to anon,authenticated
using(status='approved' and not paused and (not admin_paused or admin_paused_until is not null and admin_paused_until<=now()));
drop policy if exists nargis_deep_select_auth on public.businesses;
create policy nargis_deep_select_auth on public.businesses for select to authenticated using(
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or owner_id=(select auth.uid())
 or (status='approved' and not paused and (not admin_paused or admin_paused_until is not null and admin_paused_until<=now()))
);
