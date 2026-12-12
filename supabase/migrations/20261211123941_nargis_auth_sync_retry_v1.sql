-- Allow safe retry when an Auth provider call failed after the DB was marked fail-closed.
alter table nargis_private.admin_auth_control_audit
 drop constraint if exists admin_auth_control_audit_action_check;
alter table nargis_private.admin_auth_control_audit
 add constraint admin_auth_control_audit_action_check
 check(action in ('suspend','unsuspend','archive','restore','sync'));

create or replace function nargis_private.begin_account_auth_control_v1(
 p_action text,p_user uuid,p_reason text,p_revision bigint,p_suspended_until timestamptz,p_current_banned_until timestamptz
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed boolean; c nargis_private.account_controls%rowtype; is_restricted boolean; restriction_until timestamptz;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then
  raise exception 'super admin required' using errcode='42501';
 end if;
 if p_action not in ('suspend','unsuspend','archive','restore','sync') or p_user is null or p_user=auth.uid()
  or p_reason is null or char_length(btrim(p_reason)) not between 5 and 500
  or (p_action='suspend' and p_suspended_until is not null and p_suspended_until<=now())
  or (p_action<>'suspend' and p_suspended_until is not null)
  or (p_current_banned_until is not null and p_current_banned_until<=now()) then
  raise exception 'invalid account auth control request' using errcode='22023';
 end if;
 if p_action='sync' then
  select * into c from nargis_private.account_controls where user_id=p_user for update;
  if not found or not c.auth_sync_pending or c.revision<>p_revision then
   return jsonb_build_object('ok',false,'code','no_pending_sync');
  end if;
 else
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

create or replace function nargis_private.complete_account_auth_sync_v1(
 p_user uuid,p_actor uuid,p_action text,p_reason text,p_sessions_revoked integer,p_auth_banned boolean,p_auth_ban_until timestamptz
)
returns boolean language plpgsql security definer set search_path='' as $$
declare c nargis_private.account_controls%rowtype; is_restricted boolean;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 if p_user is null or p_actor is null or p_action not in ('suspend','unsuspend','archive','restore','sync')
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
  set auth_sync_pending=false,auth_ban_managed=is_restricted,
      auth_ban_previous_until=case when is_restricted then c.auth_ban_previous_until else null end
  where user_id=p_user;
 insert into nargis_private.admin_auth_control_audit(
  actor_id,target_id,action,reason,sessions_revoked,auth_banned,auth_ban_until
 ) values(p_actor,p_user,p_action,btrim(p_reason),p_sessions_revoked,p_auth_banned,p_auth_ban_until);
 return true;
end $$;
