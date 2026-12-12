-- Read-only definition snapshot from approved staging; not an executable migration.
-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION nargis_private.claim_phone_recovery_v1(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid;
begin
 if p_code is null or length(p_code)<>64 or p_code !~ '^[0-9a-f]{64}$' then return null; end if;
 update nargis_private.phone_recovery_v1 r set claimed_at=now()
 where r.code_hash=sha256(convert_to(p_code,'UTF8')) and r.expires_at>now()
 and r.claimed_at is null and r.completed_at is null
 and exists(select 1 from auth.users u where u.id=r.user_id and u.phone ~ '^201[0125][0-9]{8}$')
 and not exists(select 1 from public.admin_members a where a.user_id=r.user_id)
 returning r.user_id into target;
 return target;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION nargis_private.finish_phone_recovery_v1(p_code text, p_user uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 update nargis_private.phone_recovery_v1 r set completed_at=now()
 where r.user_id=p_user and r.code_hash=sha256(convert_to(p_code,'UTF8'))
 and r.claimed_at is not null and r.completed_at is null;
 if not found then return false;end if;
 delete from auth.refresh_tokens where user_id=p_user::text;
 delete from auth.sessions where user_id=p_user;
 return true;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION nargis_private.guard_phone_auth_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p text := nullif(new.phone, ''); e text := nullif(new.email, '');
begin
  if tg_op = 'UPDATE' then
    -- No unverified phone/email reassignment via the public Auth API.
    if nullif(old.phone,'') is distinct from p or nullif(old.email,'') is distinct from e
       or (nullif(new.phone_change,'') is not null and new.phone_change is distinct from old.phone_change)
       or (nullif(new.email_change,'') is not null and new.email_change is distinct from old.email_change) then
      raise exception 'Identity changes require reviewed recovery' using errcode='23514';
    end if;
    return new;
  end if;
  if p is not null then
    -- GoTrue stores international phone numbers as digits, without the plus.
    if char_length(p) <> 12 or p !~ '^201[0125][0-9]{8}$' or e is not null then
      raise exception 'Egyptian mobile number required' using errcode='23514';
    end if;
  elsif e is null or not exists (
    select 1 from nargis_private.owner_invitation i
      where i.email=lower(trim(e)) and i.claimed_at is null
  ) then
    raise exception 'Egyptian mobile number or invited owner required' using errcode='23514';
  end if;
  return new;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 1
CREATE OR REPLACE FUNCTION nargis_private.guard_reply_window()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status<>'pending' then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 return new;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION nargis_private.issue_phone_recovery_v1(p_phone text, p_reviewed boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); target uuid; code text;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) or p_reviewed is distinct from true then
  raise exception 'Not authorized' using errcode='42501';
 end if;
 if p_phone is null or length(p_phone)<>11 or p_phone !~ '^01[0125][0-9]{8}$' then
  raise exception 'Egyptian mobile required' using errcode='23514';
 end if;
 select u.id into target from auth.users u where u.phone='20'||substring(p_phone from 2)
 and not exists(select 1 from public.admin_members a where a.user_id=u.id);
 if target is null then raise exception 'No eligible account' using errcode='22023'; end if;
 code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into nargis_private.phone_recovery_v1(user_id,issued_by,code_hash,issued_at,expires_at)
 values(target,actor,sha256(convert_to(code,'UTF8')),now(),now()+interval '15 minutes')
 on conflict(user_id) do update set issued_by=excluded.issued_by,code_hash=excluded.code_hash,
 issued_at=excluded.issued_at,expires_at=excluded.expires_at,claimed_at=null,completed_at=null;
 return code;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 10
CREATE OR REPLACE FUNCTION nargis_private.notice_on_moderation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare recipient uuid; entity uuid; payload jsonb:=to_jsonb(new); biz uuid; post uuid; resident uuid;
begin
 if old.status is not distinct from new.status or new.status not in ('approved','rejected','suspended','resolved','dismissed') then return new; end if;
 entity:=coalesce(payload->>'id',payload->>'business_id')::uuid;
 biz:=(payload->>'business_id')::uuid; post:=(payload->>'post_id')::uuid;
 if tg_table_name='businesses' then recipient:=(payload->>'owner_id')::uuid;
 elsif tg_table_name='community_posts' then recipient:=(payload->>'author_id')::uuid;
 elsif tg_table_name='reports' then recipient:=(payload->>'reporter_id')::uuid;
 elsif biz is not null then select b.owner_id into recipient from public.businesses b where b.id=biz;
 elsif tg_table_name='entity_photos' and post is not null then select p.author_id into recipient from public.community_posts p where p.id=post;
 end if;
 if recipient is not null then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(recipient,tg_table_name,entity,new.status); end if;
 if tg_table_name='request_replies' and new.status='approved' then
  select p.author_id into resident from public.community_posts p join public.businesses b on b.id=biz where p.id=post and p.status='approved' and not p.closed and b.status='approved';
  if resident is not null and resident is distinct from recipient then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(resident,'reply_received',post,'approved'); end if;
 end if;
 return new;
end $function$
;

-- ACL {postgres=X/postgres,authenticated=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION nargis_private.submit_business_rating(p_business_id uuid, p_stars integer, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null) then raise exception 'verified account required' using errcode='42501'; end if;
 if p_stars is null or p_stars not between 1 and 5 or p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid rating' using errcode='22023'; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.status='approved' and not b.paused and b.owner_id<>uid) then raise exception 'rating not allowed' using errcode='42501'; end if;
 insert into nargis_private.business_ratings(business_id,reviewer_id,stars,reason) values(p_business_id,uid,p_stars,btrim(p_reason))
 on conflict(business_id,reviewer_id) do update set stars=excluded.stars,reason=excluded.reason,updated_at=now();
 return true;
end $function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION public.claim_phone_recovery_v1(p_code text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$select nargis_private.claim_phone_recovery_v1(p_code)$function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION public.finish_phone_recovery_v1(p_code text, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$select nargis_private.finish_phone_recovery_v1(p_code,p_user)$function$
;

-- ACL {postgres=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION public.issue_phone_recovery_v1(p_phone text, p_reviewed boolean)
 RETURNS text
 LANGUAGE sql
 SET search_path TO ''
AS $function$select nargis_private.issue_phone_recovery_v1(p_phone,p_reviewed)$function$
;

-- ACL {postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}; dependencies 0
CREATE OR REPLACE FUNCTION public.submit_business_rating(p_business_id uuid, p_stars integer, p_reason text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select nargis_private.submit_business_rating(p_business_id,p_stars,p_reason) $function$
;