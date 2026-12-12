-- Fix the unified audit union to exactly match the 10-column return contract.
-- Include Auth ban/session revocation events in the existing super-admin decision feed.
create or replace function nargis_private.admin_control_audit_v1(p_offset integer,p_target_type text default null,p_target_id uuid default null)
returns table(id bigint,actor_id uuid,actor_email text,target_type text,target_id uuid,action text,reason text,before_state jsonb,after_state jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 then raise exception 'invalid offset' using errcode='22023'; end if;
 return query select q.id,q.actor_id,q.actor_email,q.target_type,q.target_id,q.action,q.reason,q.before_state,q.after_state,q.created_at
 from (
  select a.id,a.actor_id,u.email::text actor_email,a.target_type,a.target_id,a.action,a.reason,a.before_state,a.after_state,a.created_at
  from nargis_private.admin_control_audit a left join auth.users u on u.id=a.actor_id
  union all
  select -c.id,c.actor_id,u.email::text,'account'::text,c.user_id,
   case when c.suspended then 'account_suspend' else 'account_unsuspend' end,
   c.reason,'{}'::jsonb,jsonb_build_object('suspended',c.suspended),'{}'::jsonb,c.created_at
  from nargis_private.account_control_audit c left join auth.users u on u.id=c.actor_id
  union all
  select -1000000000000::bigint-v.id,v.actor_id,u.email::text,'admin_role'::text,v.user_id,
   case v.action when 'approve' then 'admin_grant' when 'revoke' then 'admin_revoke' when 'reject' then 'admin_reject' else 'admin_request' end,
   coalesce(v.reason,'قرار صلاحيات قديم'),'{}'::jsonb,jsonb_build_object('legacy_action',v.action),'{}'::jsonb,v.occurred_at
  from nargis_private.admin_access_audit_v5 v left join auth.users u on u.id=v.actor_id
  union all
  select -2000000000000::bigint-v.id,v.actor_id,u.email::text,'account'::text,v.target_id,
   case v.action when 'suspend' then 'account_auth_suspend' when 'unsuspend' then 'account_auth_unsuspend'
    when 'archive' then 'account_auth_archive' when 'restore' then 'account_auth_restore' else 'account_auth_sync' end,
   v.reason,jsonb_build_object('sessions_revoked',v.sessions_revoked),
   jsonb_build_object('auth_banned',v.auth_banned,'auth_ban_until',v.auth_ban_until),v.created_at
  from nargis_private.admin_auth_control_audit v left join auth.users u on u.id=v.actor_id
 ) q
 where (p_target_type is null or q.target_type=p_target_type) and (p_target_id is null or q.target_id=p_target_id)
 order by q.created_at desc,q.id desc limit 50 offset p_offset;
end $$;
revoke all on function nargis_private.admin_control_audit_v1(integer,text,uuid) from public,anon,authenticated;
grant execute on function nargis_private.admin_control_audit_v1(integer,text,uuid) to authenticated;
