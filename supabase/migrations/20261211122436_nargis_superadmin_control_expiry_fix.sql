-- Ensure expired suspensions do not keep verified admins permanently ineligible.
create or replace function nargis_private.v5_verified_google(p_uid uuid) returns boolean
language sql stable security definer set search_path to '' as $$
 select exists(select 1 from auth.users u
  where u.id=p_uid and u.email_confirmed_at is not null
   and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google')
   and not exists(select 1 from nargis_private.account_controls c where c.user_id=u.id
    and (c.deleted_at is not null or (c.suspended and (c.suspended_until is null or c.suspended_until>now())))))
$$;
revoke all on function nargis_private.v5_verified_google(uuid) from public,anon,authenticated;
grant execute on function nargis_private.v5_verified_google(uuid) to authenticated;
