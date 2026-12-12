create table nargis_private.owner_invitation (
 singleton boolean primary key default true check(singleton),
 email text not null check(email=lower(trim(email))),
 claimed_by uuid references auth.users(id) on delete set null,
 claimed_at timestamptz
);
alter table nargis_private.owner_invitation enable row level security;
revoke all on nargis_private.owner_invitation from public,anon,authenticated;
create function nargis_private.claim_first_admin() returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then return false; end if;
 update nargis_private.owner_invitation i set claimed_by=uid,claimed_at=now()
 where i.singleton and i.claimed_at is null and not exists(select 1 from public.admin_members)
 and exists(select 1 from auth.users u where u.id=uid and lower(u.email)=i.email and u.email_confirmed_at is not null);
 if not found then return false; end if;
 insert into public.admin_members(user_id) values(uid) on conflict do nothing;
 return true;
end $$;
revoke all on function nargis_private.claim_first_admin() from public,anon,authenticated;
grant execute on function nargis_private.claim_first_admin() to authenticated;
create function public.claim_first_admin() returns boolean language sql security invoker set search_path='' as $$ select nargis_private.claim_first_admin() $$;
revoke all on function public.claim_first_admin() from public,anon,authenticated;
grant execute on function public.claim_first_admin() to authenticated;
-- Owner invitation provisioned separately in remote development database; email not committed.
