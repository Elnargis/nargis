-- Candidate migration, for disposable Supabase acceptance before hosted deployment.
-- No OTP means phone_confirmed_at is technical auto-confirmation, NOT proof of ownership.
-- Preserve existing auth records; never grant admin membership from a phone number.
begin;
create or replace function nargis_private.guard_phone_auth_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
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
end $$;
revoke all on function nargis_private.guard_phone_auth_v1() from public, anon, authenticated;
create trigger nargis_guard_phone_auth_v1 before insert or update of phone,email,phone_change,email_change on auth.users
for each row execute function nargis_private.guard_phone_auth_v1();
commit;
