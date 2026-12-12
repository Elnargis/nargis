-- Keep administrative pause/archive state out of owner-controlled business writes.
create or replace function nargis_private.guard_business_admin_control_fields()
returns trigger language plpgsql security definer set search_path='' as $$
declare is_super boolean;
begin
 if auth.uid() is null then return new; end if;
 is_super:=nargis_private.v5_is_super_admin();
 if is_super then return new; end if;
 if tg_op='INSERT' then
  if coalesce(new.admin_paused,false) or new.admin_paused_until is not null or new.admin_pause_reason is not null
   or new.admin_deleted_at is not null or new.admin_deleted_by is not null or new.admin_deleted_reason is not null
   or new.admin_deleted_previous_status is not null or new.admin_deleted_previous_paused is not null
   or new.admin_deleted_previous_admin_paused is not null or new.admin_deleted_previous_admin_paused_until is not null then
   raise exception 'administrative business controls are read-only' using errcode='42501';
  end if;
 else
  if new.admin_paused is distinct from old.admin_paused or new.admin_paused_until is distinct from old.admin_paused_until
   or new.admin_pause_reason is distinct from old.admin_pause_reason or new.admin_deleted_at is distinct from old.admin_deleted_at
   or new.admin_deleted_by is distinct from old.admin_deleted_by or new.admin_deleted_reason is distinct from old.admin_deleted_reason
   or new.admin_deleted_previous_status is distinct from old.admin_deleted_previous_status
   or new.admin_deleted_previous_paused is distinct from old.admin_deleted_previous_paused
   or new.admin_deleted_previous_admin_paused is distinct from old.admin_deleted_previous_admin_paused
   or new.admin_deleted_previous_admin_paused_until is distinct from old.admin_deleted_previous_admin_paused_until then
   raise exception 'administrative business controls are read-only' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function nargis_private.guard_business_admin_control_fields() from public,anon,authenticated;
drop trigger if exists business_admin_control_fields_guard on public.businesses;
create trigger business_admin_control_fields_guard before insert or update on public.businesses
for each row execute function nargis_private.guard_business_admin_control_fields();
drop policy if exists businesses_public_read on public.businesses;
create policy businesses_public_read on public.businesses for select to anon,authenticated
using(status='approved' and admin_deleted_at is null and not paused and (not admin_paused or admin_paused_until is not null and admin_paused_until<=now()));
drop policy if exists nargis_deep_select_auth on public.businesses;
create policy nargis_deep_select_auth on public.businesses for select to authenticated using(
 exists(select 1 from public.admin_members where user_id=(select auth.uid()))
 or owner_id=(select auth.uid())
 or (status='approved' and admin_deleted_at is null and not paused and (not admin_paused or admin_paused_until is not null and admin_paused_until<=now()))
);
