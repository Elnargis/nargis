-- STAGED ONLY; run after N12_business_operations during integration acceptance.

create policy verification_resubmit_owner on public.business_verifications for update to authenticated
 using(status='rejected' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'))
 with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
grant update(reward,target) on public.loyalty_programs to authenticated;
grant update(title,description,price,target,ends_at) on public.group_campaigns to authenticated;
create policy loyalty_resubmit_owner on public.loyalty_programs for update to authenticated
 using(status in ('pending','rejected') and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'))
 with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy group_resubmit_owner on public.group_campaigns for update to authenticated
 using(status in ('pending','rejected') and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'))
 with check(status='pending' and ends_at>now() and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
-- Terms cannot change once approved/suspended or while any membership remains.
-- Definer is necessary to see all members independently of caller RLS; no direct execution.
create function nargis_private.guard_program_terms() returns trigger language plpgsql security definer set search_path='' as $$
declare changed boolean; has_members boolean;
begin
 if tg_table_name='loyalty_programs' then
  changed:=old.reward is distinct from new.reward or old.target is distinct from new.target;
  if changed then select exists(select 1 from public.loyalty_members m where m.program_id=old.id) into has_members; end if;
 else
  changed:=old.title is distinct from new.title or old.description is distinct from new.description or old.price is distinct from new.price or old.target is distinct from new.target or old.ends_at is distinct from new.ends_at;
  if changed then select exists(select 1 from public.group_members m where m.campaign_id=old.id) into has_members; end if;
 end if;
 if changed and (old.status not in ('pending','rejected') or new.status<>'pending' or has_members or not exists(select 1 from public.businesses b where b.id=old.business_id and b.owner_id=auth.uid() and b.status='approved')) then raise exception 'program terms locked' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function nargis_private.guard_program_terms() from public,anon,authenticated;
create trigger loyalty_terms_guard before update on public.loyalty_programs for each row execute function nargis_private.guard_program_terms();
create trigger group_terms_guard before update on public.group_campaigns for each row execute function nargis_private.guard_program_terms();
