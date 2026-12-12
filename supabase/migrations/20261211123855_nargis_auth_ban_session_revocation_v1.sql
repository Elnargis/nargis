-- NARGIS AUTH BAN + SESSION REVOCATION V1. Staging-only rollout.
-- Access tokens are stateless JWTs: delete their backing sessions and require session_id
-- to exist on every authenticated Data API operation, so old JWTs fail immediately.

alter table nargis_private.account_controls
 add column if not exists auth_sync_pending boolean not null default false,
 add column if not exists auth_ban_managed boolean not null default false,
 add column if not exists auth_ban_previous_until timestamptz;

create table if not exists nargis_private.admin_auth_control_audit(
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 target_id uuid not null,
 action text not null check(action in ('suspend','unsuspend','archive','restore')),
 reason text not null check(char_length(btrim(reason)) between 5 and 500),
 sessions_revoked integer not null default 0 check(sessions_revoked>=0),
 auth_banned boolean not null,
 auth_ban_until timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists admin_auth_control_audit_target_idx
 on nargis_private.admin_auth_control_audit(target_id,created_at desc,id desc);
alter table nargis_private.admin_auth_control_audit enable row level security;
revoke all on nargis_private.admin_auth_control_audit from public,anon,authenticated;

create or replace function nargis_private.is_account_access_allowed(p_user uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and p_session is not null
 and not exists(
  select 1 from nargis_private.account_controls c
  where c.user_id=p_user and (
   c.auth_sync_pending or c.deleted_at is not null
   or (c.suspended and (c.suspended_until is null or c.suspended_until>now()))
  )
 )
 and exists(select 1 from auth.users u where u.id=p_user and (u.banned_until is null or u.banned_until<=now()))
 and exists(select 1 from auth.sessions s
  where s.id=p_session and s.user_id=p_user and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function nargis_private.is_account_access_allowed(uuid,uuid) from public,anon;
grant execute on function nargis_private.is_account_access_allowed(uuid,uuid) to authenticated,service_role;

create or replace function nargis_private.require_active_actor()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and exists(
  select 1 from nargis_private.account_controls c
  where c.user_id=auth.uid() and (
   c.auth_sync_pending or c.deleted_at is not null
   or (c.suspended and (c.suspended_until is null or c.suspended_until>now()))
  )
 ) then
  raise exception 'account actions suspended' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function nargis_private.require_active_actor() from public,anon,authenticated;

-- A restrictive policy composes with (and never replaces) each table's existing policy.
-- This also validates session_id so a JWT from a deleted session cannot continue using RLS.
do $$
declare r record;
begin
 for r in
  select n.nspname,c.relname
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind='r' and n.nspname='public' and c.relrowsecurity
 loop
  execute format('drop policy if exists nargis_active_session_guard on %I.%I',r.nspname,r.relname);
  execute format(
   'create policy nargis_active_session_guard on %I.%I as restrictive for all to authenticated using (nargis_private.is_account_access_allowed((select auth.uid()), nullif(auth.jwt()->>''session_id'','''')::uuid)) with check (nargis_private.is_account_access_allowed((select auth.uid()), nullif(auth.jwt()->>''session_id'','''')::uuid))',
   r.nspname,r.relname
  );
 end loop;
end $$;

drop policy if exists nargis_active_session_guard on storage.objects;
create policy nargis_active_session_guard on storage.objects
 as restrictive for all to authenticated
 using(nargis_private.is_account_access_allowed((select auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid))
 with check(nargis_private.is_account_access_allowed((select auth.uid()),nullif(auth.jwt()->>'session_id','')::uuid));

-- The Auth admin ban blocks sign-in and refresh. Removing auth.sessions cascades to
-- auth.refresh_tokens; the RLS policy above invalidates already-issued access JWTs.
create or replace function nargis_private.revoke_account_sessions_v1(p_user uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare deleted_count integer;
begin
 if coalesce(auth.role(),'')<>'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_user is null then raise exception 'user required' using errcode='22023'; end if;
 delete from auth.sessions where user_id=p_user;
 get diagnostics deleted_count=row_count;
 return deleted_count;
end $$;
revoke all on function nargis_private.revoke_account_sessions_v1(uuid) from public,anon,authenticated;
grant execute on function nargis_private.revoke_account_sessions_v1(uuid) to service_role;
create or replace function public.revoke_account_sessions_v1(p_user uuid)
returns integer language sql security invoker set search_path='' as $$
 select nargis_private.revoke_account_sessions_v1(p_user)
$$;
revoke all on function public.revoke_account_sessions_v1(uuid) from public,anon,authenticated;
grant execute on function public.revoke_account_sessions_v1(uuid) to service_role;

-- One atomic DB transition marks the account fail-closed before the Edge Function
-- touches Auth. The caller's JWT is retained for the super-admin check and audit actor.
create or replace function nargis_private.begin_account_auth_control_v1(
 p_action text,p_user uuid,p_reason text,p_revision bigint,p_suspended_until timestamptz,p_current_banned_until timestamptz
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed boolean; c nargis_private.account_controls%rowtype; is_restricted boolean; restriction_until timestamptz;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then
  raise exception 'super admin required' using errcode='42501';
 end if;
 if p_action not in ('suspend','unsuspend','archive','restore') or p_user is null or p_user=auth.uid()
  or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500
  or (p_action='suspend' and p_suspended_until is not null and p_suspended_until<=now())
  or (p_action<>'suspend' and p_suspended_until is not null)
  or (p_current_banned_until is not null and p_current_banned_until<=now()) then
  raise exception 'invalid account auth control request' using errcode='22023';
 end if;
 if p_action in ('suspend','unsuspend') then
  changed:=nargis_private.set_account_control_v2(
   p_user,p_action='suspend',p_reason,p_revision,
   case when p_action='suspend' then p_suspended_until else null end
  );
 else
  changed:=nargis_private.set_account_deleted_v1(p_user,p_action='archive',p_reason,p_revision);
 end if;
 if not changed then return jsonb_build_object('ok',false,'code','stale_or_unchanged'); end if;

 select * into c from nargis_private.account_controls where user_id=p_user for update;
 if not c.auth_ban_managed then
  update nargis_private.account_controls
   set auth_ban_managed=true,auth_ban_previous_until=p_current_banned_until
   where user_id=p_user returning * into c;
 end if;
 update nargis_private.account_controls set auth_sync_pending=true where user_id=p_user returning * into c;

 is_restricted:=c.deleted_at is not null or (c.suspended and (c.suspended_until is null or c.suspended_until>now()));
 restriction_until:=case
  when c.deleted_at is not null or (c.suspended and c.suspended_until is null) then null
  when c.suspended and c.suspended_until>now() then c.suspended_until
  else null
 end;
 return jsonb_build_object(
  'ok',true,'user_id',p_user,'action',p_action,'revision',c.revision,
  'is_restricted',is_restricted,'restriction_until',restriction_until,
  'previous_banned_until',c.auth_ban_previous_until,'auth_sync_pending',true
 );
end $$;
revoke all on function nargis_private.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function nargis_private.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz) to authenticated;
create or replace function public.begin_account_auth_control_v1(
 p_action text,p_user uuid,p_reason text,p_revision bigint,p_suspended_until timestamptz,p_current_banned_until timestamptz
)
returns jsonb language sql security invoker set search_path='' as $$
 select nargis_private.begin_account_auth_control_v1(p_action,p_user,p_reason,p_revision,p_suspended_until,p_current_banned_until)
$$;
revoke all on function public.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.begin_account_auth_control_v1(text,uuid,text,bigint,timestamptz,timestamptz) to authenticated;

create or replace function nargis_private.complete_account_auth_sync_v1(
 p_user uuid,p_actor uuid,p_action text,p_reason text,p_sessions_revoked integer,p_auth_banned boolean,p_auth_ban_until timestamptz
)
returns boolean language plpgsql security definer set search_path='' as $$
declare c nargis_private.account_controls%rowtype; is_restricted boolean;
begin
 if coalesce(auth.role(),'')<>'service_role' then
  raise exception 'service role required' using errcode='42501';
 end if;
 if p_user is null or p_actor is null or p_action not in ('suspend','unsuspend','archive','restore')
  or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500
  or p_sessions_revoked is null or p_sessions_revoked<0 or p_auth_banned is null then
  raise exception 'invalid auth sync completion' using errcode='22023';
 end if;
 select * into c from nargis_private.account_controls where user_id=p_user for update;
 if not found or not c.auth_sync_pending then return false; end if;
 is_restricted:=c.deleted_at is not null or (c.suspended and (c.suspended_until is null or c.suspended_until>now()));
 if p_auth_banned is distinct from (is_restricted or (c.auth_ban_previous_until is not null and c.auth_ban_previous_until>now())) then
  raise exception 'auth ban does not match effective account restrictions' using errcode='22023';
 end if;
 update nargis_private.account_controls
  set auth_sync_pending=false,
      auth_ban_managed=is_restricted,
      auth_ban_previous_until=case when is_restricted then c.auth_ban_previous_until else null end
  where user_id=p_user;
 insert into nargis_private.admin_auth_control_audit(
  actor_id,target_id,action,reason,sessions_revoked,auth_banned,auth_ban_until
 ) values(p_actor,p_user,p_action,btrim(p_reason),p_sessions_revoked,p_auth_banned,p_auth_ban_until);
 return true;
end $$;
revoke all on function nargis_private.complete_account_auth_sync_v1(uuid,uuid,text,text,integer,boolean,timestamptz) from public,anon,authenticated;
grant execute on function nargis_private.complete_account_auth_sync_v1(uuid,uuid,text,text,integer,boolean,timestamptz) to service_role;
create or replace function public.complete_account_auth_sync_v1(
 p_user uuid,p_actor uuid,p_action text,p_reason text,p_sessions_revoked integer,p_auth_banned boolean,p_auth_ban_until timestamptz
)
returns boolean language sql security invoker set search_path='' as $$
 select nargis_private.complete_account_auth_sync_v1(p_user,p_actor,p_action,p_reason,p_sessions_revoked,p_auth_banned,p_auth_ban_until)
$$;
revoke all on function public.complete_account_auth_sync_v1(uuid,uuid,text,text,integer,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.complete_account_auth_sync_v1(uuid,uuid,text,text,integer,boolean,timestamptz) to service_role;

-- New list RPC exposes a fail-closed sync status without changing the existing API shape.
create or replace function nargis_private.admin_accounts_control_v2(p_query text,p_offset integer)
returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,suspended_until timestamptz,deleted_at timestamptz,reason text,revision bigint,is_admin boolean,is_super_admin boolean,protected boolean,auth_sync_pending boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 or char_length(coalesce(p_query,''))>254 then raise exception 'invalid query' using errcode='22023'; end if;
 return query
 select u.id,u.email::text,p.display_name,(u.email_confirmed_at is not null),
  coalesce(c.suspended,false) and (c.suspended_until is null or c.suspended_until>now()),
  c.suspended_until,c.deleted_at,c.reason,coalesce(c.revision,0::bigint),
  (a.user_id is not null),
  (nargis_private.v5_is_super_admin() and u.id=(select i.claimed_by from nargis_private.owner_invitation i where i.singleton)),
  (a.user_id is not null or exists(select 1 from nargis_private.owner_invitation i where i.email=lower(u.email))),
  coalesce(c.auth_sync_pending,false)
 from auth.users u left join public.profiles p on p.id=u.id
 left join public.admin_members a on a.user_id=u.id
 left join nargis_private.account_controls c on c.user_id=u.id
 where coalesce(trim(p_query),'')='' or u.id::text=trim(p_query)
  or position(lower(trim(p_query)) in lower(coalesce(u.email,'')))>0
  or position(lower(trim(p_query)) in lower(coalesce(p.display_name,'')))>0
 order by u.created_at desc,u.id desc limit 25 offset p_offset;
end $$;
revoke all on function nargis_private.admin_accounts_control_v2(text,integer) from public,anon,authenticated;
grant execute on function nargis_private.admin_accounts_control_v2(text,integer) to authenticated;
create or replace function public.admin_accounts_control_v2(p_query text,p_offset integer)
returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,suspended_until timestamptz,deleted_at timestamptz,reason text,revision bigint,is_admin boolean,is_super_admin boolean,protected boolean,auth_sync_pending boolean)
language sql stable security invoker set search_path='' as $$
 select * from nargis_private.admin_accounts_control_v2(p_query,p_offset)
$$;
revoke all on function public.admin_accounts_control_v2(text,integer) from public,anon,authenticated;
grant execute on function public.admin_accounts_control_v2(text,integer) to authenticated;
