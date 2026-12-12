-- Candidate migration: isolated acceptance only.
begin;
create table nargis_private.phone_recovery_v1 (
 user_id uuid primary key references auth.users(id) on delete cascade,
 issued_by uuid not null references auth.users(id),
 code_hash bytea not null unique,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null,
 claimed_at timestamptz,
 completed_at timestamptz,
 check(expires_at>issued_at)
);
alter table nargis_private.phone_recovery_v1 enable row level security;
revoke all on nargis_private.phone_recovery_v1 from public,anon,authenticated,service_role;
create function nargis_private.issue_phone_recovery_v1(p_phone text,p_reviewed boolean)
returns text language plpgsql security definer set search_path='' as $$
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
end $$;
create function public.issue_phone_recovery_v1(p_phone text,p_reviewed boolean)
returns text language sql security invoker set search_path='' as $$select nargis_private.issue_phone_recovery_v1(p_phone,p_reviewed)$$;
revoke all on function nargis_private.issue_phone_recovery_v1(text,boolean),public.issue_phone_recovery_v1(text,boolean) from public,anon,authenticated,service_role;
grant execute on function nargis_private.issue_phone_recovery_v1(text,boolean),public.issue_phone_recovery_v1(text,boolean) to authenticated;

-- Only the server may consume a recovery capability. Atomic claim prevents replay.
create function nargis_private.claim_phone_recovery_v1(p_code text)
returns uuid language plpgsql security definer set search_path='' as $$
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
end $$;
create function public.claim_phone_recovery_v1(p_code text)
returns uuid language sql security invoker set search_path='' as $$select nargis_private.claim_phone_recovery_v1(p_code)$$;
revoke all on function nargis_private.claim_phone_recovery_v1(text),public.claim_phone_recovery_v1(text) from public,anon,authenticated,service_role;
grant usage on schema nargis_private to service_role;
grant execute on function nargis_private.claim_phone_recovery_v1(text),public.claim_phone_recovery_v1(text) to service_role;

-- Invalidate refresh sessions, not existing short-lived access JWTs.
create function nargis_private.finish_phone_recovery_v1(p_code text,p_user uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update nargis_private.phone_recovery_v1 r set completed_at=now()
 where r.user_id=p_user and r.code_hash=sha256(convert_to(p_code,'UTF8'))
 and r.claimed_at is not null and r.completed_at is null;
 if not found then return false;end if;
 delete from auth.refresh_tokens where user_id=p_user::text;
 delete from auth.sessions where user_id=p_user;
 return true;
end $$;
create function public.finish_phone_recovery_v1(p_code text,p_user uuid)
returns boolean language sql security invoker set search_path='' as $$select nargis_private.finish_phone_recovery_v1(p_code,p_user)$$;
revoke all on function nargis_private.finish_phone_recovery_v1(text,uuid),public.finish_phone_recovery_v1(text,uuid) from public,anon,authenticated,service_role;
grant execute on function nargis_private.finish_phone_recovery_v1(text,uuid),public.finish_phone_recovery_v1(text,uuid) to service_role;
commit;
