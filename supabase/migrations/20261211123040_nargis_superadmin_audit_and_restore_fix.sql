-- Preserve existing administrative pause metadata on restore and include legacy decisions in the unified audit stream.
create or replace function nargis_private.set_business_control_v1(p_business uuid,p_action text,p_reason text,p_until timestamptz,p_revision bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; owner_uid uuid; next_status text;
begin
 if auth.uid() is null or not nargis_private.v5_is_super_admin() then raise exception 'super admin required' using errcode='42501'; end if;
 if p_business is null or p_action is null or p_action not in ('pause','resume','delete','restore') or p_reason is null
  or char_length(btrim(p_reason)) not between 5 and 500 or p_revision is null or p_revision<1
  or (p_action='pause' and p_until is not null and p_until<=now()) then raise exception 'invalid decision' using errcode='22023'; end if;
 select * into b from public.businesses where id=p_business for update;
 if not found or b.review_revision<>p_revision then return false; end if;
 select owner_id into owner_uid from public.businesses where id=p_business;
 if exists(select 1 from nargis_private.owner_invitation i where i.claimed_by=owner_uid) then raise exception 'protected owner activity' using errcode='42501'; end if;
 if b.admin_deleted_at is not null and p_action in ('pause','resume') then raise exception 'business deleted' using errcode='42501'; end if;
 if p_action='pause' then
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
   admin_deleted_at=null,admin_deleted_by=null,admin_deleted_reason=null,admin_deleted_previous_status=null,
   admin_deleted_previous_paused=null,admin_deleted_previous_admin_paused=null,admin_deleted_previous_admin_paused_until=null,
   review_reason=null where id=p_business;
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
  select -c.id,c.actor_id,u.email::text,'account'::text,c.user_id,case when c.suspended then 'account_suspend' else 'account_unsuspend' end,
   c.reason,'{}'::jsonb,jsonb_build_object('suspended',c.suspended),'{}'::jsonb,c.created_at
  from nargis_private.account_control_audit c left join auth.users u on u.id=c.actor_id
  union all
  select -1000000000000::bigint-v.id,v.actor_id,u.email::text,'admin_role'::text,v.user_id,
   case v.action when 'approve' then 'admin_grant' when 'revoke' then 'admin_revoke' when 'reject' then 'admin_reject' else 'admin_request' end,
   coalesce(v.reason,'قرار صلاحيات قديم'),'{}'::jsonb,jsonb_build_object('legacy_action',v.action),'{}'::jsonb,v.occurred_at
  from nargis_private.admin_access_audit_v5 v left join auth.users u on u.id=v.actor_id
 ) q
 where (p_target_type is null or q.target_type=p_target_type) and (p_target_id is null or q.target_id=p_target_id)
 order by q.created_at desc,q.id desc limit 50 offset p_offset;
end $$;
revoke all on function nargis_private.admin_control_audit_v1(integer,text,uuid) from public,anon,authenticated;
grant execute on function nargis_private.admin_control_audit_v1(integer,text,uuid) to authenticated;
