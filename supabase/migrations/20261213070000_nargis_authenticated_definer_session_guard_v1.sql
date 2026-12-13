-- NARGIS authenticated SECURITY DEFINER session hardening V1.
-- Adds the active JWT/session predicate at the implementation boundary. This is
-- intentionally a database migration: RLS cannot protect writes made by a
-- SECURITY DEFINER function running with its owner's privileges.

create or replace function nargis_private.require_active_session()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_session_claim text := auth.jwt()->>'session_id';
  v_session uuid;
begin
  -- Trusted server-side service-role jobs do not have an end-user session.
  if coalesce(auth.role(), '') = 'service_role' then
    return;
  end if;

  if v_user is null
     or v_session_claim is null
     or v_session_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'active user session required' using errcode = '42501';
  end if;

  v_session := v_session_claim::uuid;

  if not nargis_private.is_account_access_allowed(v_user, v_session) then
    raise exception 'active user session required' using errcode = '42501';
  end if;
end
$function$;

revoke all on function nargis_private.require_active_session() from public, anon, authenticated;

-- Keep v5_is_super_admin() as the role/identity predicate, but make it false
-- for revoked, expired, mismatched, banned, deleted, or suspended sessions.
create or replace function nargis_private.v5_is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select nargis_private.is_account_access_allowed(
           auth.uid(),
           case
             when coalesce(auth.jwt()->>'session_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
             then (auth.jwt()->>'session_id')::uuid
             else null
           end
         )
     and exists (
       select 1
       from nargis_private.owner_invitation i
       join auth.users u on u.id = i.claimed_by
       join public.admin_members a on a.user_id = u.id
       where i.singleton
         and i.claimed_at is not null
         and u.id = auth.uid()
         and lower(u.email) = i.email
         and i.email = 'abdelrahmanalaaegy@gmail.com'
         and nargis_private.v5_verified_google(u.id)
     )
$function$;

-- Patch every authenticated-executable PL/pgSQL SECURITY DEFINER entry point.
-- This includes private implementations called by public SECURITY INVOKER
-- wrappers, legacy RPCs, owner mutations, bootstrap, notification controls,
-- reads, and the admin/broadcast paths. The patch is applied to the function
-- implementation itself, never only to the public wrapper.
do $migration$
declare
  r record;
  v_definition text;
  v_patched text;
  v_pattern constant text := '(?im)^([[:blank:]]*BEGIN[[:blank:]]*)
  v_guard constant text := E'BEGIN\n  PERFORM nargis_private.require_active_session();';
begin
  for r in
    select p.oid, n.nspname, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where p.prokind = 'f'
      and p.prosecdef
      and l.lanname = 'plpgsql'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and p.prorettype <> 'trigger'::regtype
      and n.nspname in ('nargis_private', 'nargis_growth_private', 'public')
      and p.proname = any (array[
        'set_business_control_v1',
        'set_admin_role_v1',
        'set_account_control_v2',
        'set_account_deleted_v1',
        'set_account_control',
        'begin_account_auth_control_v1',
        'v5_decide_admin',
        'set_business_pause',
        'submit_verification',
        'admin_accounts',
        'account_control_history',
        'admin_accounts_control_v1',
        'admin_accounts_control_v2',
        'admin_businesses_control_v1',
        'admin_control_audit_v1',
        'v5_admin_access_list',
        'notice_permissions_read_v2',
        'notice_permission_set_v2',
        'broadcast_v2',
        'claim_trial_v2',
        'claim_first_admin'
      ])
    order by n.nspname, p.proname, p.oid
  loop
    v_definition := pg_get_functiondef(r.oid);

    if position('PERFORM nargis_private.require_active_session();' in v_definition) = 0 then
      v_patched := regexp_replace(v_definition, v_pattern, v_guard, 'i');
      if v_patched = v_definition then
        raise exception 'Could not inject session guard into %.% (OID %)',
          r.nspname, r.proname, r.oid;
      end if;
      execute v_patched;
    end if;
  end loop;

  -- Fail closed if any authenticated PL/pgSQL SECURITY DEFINER entry point
  -- was missed by the injection pass.
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where p.prokind = 'f'
      and p.prosecdef
      and l.lanname = 'plpgsql'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and p.prorettype <> 'trigger'::regtype
      and n.nspname in ('nargis_private', 'nargis_growth_private', 'public')
      and p.proname = any (array[
        'set_business_control_v1',
        'set_admin_role_v1',
        'set_account_control_v2',
        'set_account_deleted_v1',
        'set_account_control',
        'begin_account_auth_control_v1',
        'v5_decide_admin',
        'set_business_pause',
        'submit_verification',
        'admin_accounts',
        'account_control_history',
        'admin_accounts_control_v1',
        'admin_accounts_control_v2',
        'admin_businesses_control_v1',
        'admin_control_audit_v1',
        'v5_admin_access_list',
        'notice_permissions_read_v2',
        'notice_permission_set_v2',
        'broadcast_v2',
        'claim_trial_v2',
        'claim_first_admin'
      ])
      and position('PERFORM nargis_private.require_active_session();' in pg_get_functiondef(p.oid)) = 0
  ) then
    raise exception 'An authenticated PL/pgSQL SECURITY DEFINER function remains without the active-session guard';
  end if;
end
$migration$;

comment on function nargis_private.require_active_session() is
  'Fails closed unless the authenticated JWT session is present, active, owned by auth.uid(), and the account is allowed.';
;
  v_guard constant text := E'BEGIN\\n  PERFORM nargis_private.require_active_session();';
begin
  for r in
    select p.oid, n.nspname, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where p.prokind = 'f'
      and p.prosecdef
      and l.lanname = 'plpgsql'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and not (n.nspname = 'nargis_private' and p.proname = 'require_active_session')
    order by n.nspname, p.proname, p.oid
  loop
    v_definition := pg_get_functiondef(r.oid);

    if position('PERFORM nargis_private.require_active_session();' in v_definition) = 0 then
      v_patched := regexp_replace(v_definition, v_pattern, v_guard, 'i');
      if v_patched = v_definition then
        raise exception 'Could not inject session guard into %.% (OID %)',
          r.nspname, r.proname, r.oid;
      end if;
      execute v_patched;
    end if;
  end loop;

  -- Fail closed if any authenticated PL/pgSQL SECURITY DEFINER entry point
  -- was missed by the injection pass.
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where p.prokind = 'f'
      and p.prosecdef
      and l.lanname = 'plpgsql'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and not (n.nspname = 'nargis_private' and p.proname = 'require_active_session')
      and position('PERFORM nargis_private.require_active_session();' in pg_get_functiondef(p.oid)) = 0
  ) then
    raise exception 'An authenticated PL/pgSQL SECURITY DEFINER function remains without the active-session guard';
  end if;
end
$migration$;

comment on function nargis_private.require_active_session() is
  'Fails closed unless the authenticated JWT session is present, active, owned by auth.uid(), and the account is allowed.';
