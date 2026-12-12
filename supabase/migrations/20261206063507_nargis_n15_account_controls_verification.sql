-- STAGED ONLY: after N14. No Auth deletion or remote execution.

create table nargis_private.account_controls (
 user_id uuid primary key references auth.users(id) on delete cascade,
 suspended boolean not null, reason text not null check(char_length(trim(reason)) between 5 and 500),
 revision bigint not null default 1 check(revision>0), changed_at timestamptz not null default now()
);
alter table nargis_private.account_controls enable row level security;
revoke all on nargis_private.account_controls from public,anon,authenticated;
create table nargis_private.account_control_audit (
 id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, suspended boolean not null, reason text not null,
 created_at timestamptz not null default now()
);
alter table nargis_private.account_control_audit enable row level security;
revoke all on nargis_private.account_control_audit from public,anon,authenticated;
create function nargis_private.require_active_actor() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and exists(select 1 from nargis_private.account_controls c where c.user_id=auth.uid() and c.suspended) then
  raise exception 'account actions suspended' using errcode='42501';
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
revoke all on function nargis_private.require_active_actor() from public,anon,authenticated;
-- Account restriction affects mutations, not access to one's records, appeals or privacy requests.
alter table public.account_requests drop constraint account_requests_kind_check, add constraint account_requests_kind_check check(kind in ('export','closure','restriction_review'));
create trigger nargis_active_actor before insert or update or delete on public.profiles for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.businesses for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.favorites for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.catalog_items for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.offers for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.community_posts for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.request_replies for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.business_verifications for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.reports for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.business_events for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.loyalty_programs for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.loyalty_members for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.loyalty_events for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.group_campaigns for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.group_members for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.business_availability for each row execute function nargis_private.require_active_actor();
create trigger nargis_active_actor before insert or update or delete on public.entity_photos for each row execute function nargis_private.require_active_actor();
create function nargis_private.my_account_control() returns table(suspended boolean,reason text) language sql stable security definer set search_path='' as $$
 select c.suspended,c.reason from nargis_private.account_controls c where c.user_id=auth.uid() $$;
create function nargis_private.admin_accounts(p_query text,p_offset integer) returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,reason text,revision bigint,is_admin boolean,protected boolean) language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 if p_offset is null or p_offset not between 0 and 240000 or char_length(coalesce(p_query,''))>254 then raise exception 'invalid query'; end if;
 return query select u.id,u.email::text,p.display_name,u.email_confirmed_at is not null,coalesce(c.suspended,false),c.reason,coalesce(c.revision,0::bigint),a.user_id is not null,
 (a.user_id is not null or exists(select 1 from nargis_private.owner_invitation i where i.email=lower(u.email)))
 from auth.users u left join public.profiles p on p.id=u.id left join public.admin_members a on a.user_id=u.id left join nargis_private.account_controls c on c.user_id=u.id
 where coalesce(trim(p_query),'')='' or u.id::text=trim(p_query) or position(lower(trim(p_query)) in lower(coalesce(u.email,'')))>0 or position(lower(trim(p_query)) in lower(coalesce(p.display_name,'')))>0
 order by u.created_at desc,u.id desc limit 25 offset p_offset;
end $$;
create function nargis_private.set_account_control(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare target_email text; old_revision bigint; old_state boolean;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 if p_user is null or p_user=auth.uid() or p_suspended is null or p_revision is null or p_revision<0 or p_reason is null or char_length(trim(p_reason)) not between 5 and 500 then raise exception 'invalid decision'; end if;
 select lower(u.email) into target_email from auth.users u where u.id=p_user for update;
 if not found or exists(select 1 from public.admin_members a where a.user_id=p_user) or exists(select 1 from nargis_private.owner_invitation i where i.email=target_email) then raise exception 'protected account' using errcode='42501'; end if;
 select c.revision,c.suspended into old_revision,old_state from nargis_private.account_controls c where c.user_id=p_user;
 if coalesce(old_revision,0)<>p_revision or coalesce(old_state,false)=p_suspended then return false; end if;
 insert into nargis_private.account_controls(user_id,suspended,reason,revision) values(p_user,p_suspended,trim(p_reason),1)
 on conflict(user_id) do update set suspended=excluded.suspended,reason=excluded.reason,revision=account_controls.revision+1,changed_at=now();
 insert into nargis_private.account_control_audit(user_id,actor_id,suspended,reason) values(p_user,auth.uid(),p_suspended,trim(p_reason));
 return true;
end $$;
create function nargis_private.account_control_history(p_user uuid,p_offset integer) returns table(suspended boolean,reason text,created_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members a where a.user_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 if p_user is null or p_offset is null or p_offset not between 0 and 240000 then raise exception 'invalid query'; end if;
 return query select a.suspended,a.reason,a.created_at from nargis_private.account_control_audit a where a.user_id=p_user order by a.created_at desc,a.id desc limit 25 offset p_offset;
end $$;
-- Evidence kept separate from the public verification badge. No identity documents or personal addresses.
create table public.verification_details (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 method text not null check(method in ('public_contact','public_store','professional_reference')),
 note text not null check(char_length(trim(note)) between 10 and 500), updated_at timestamptz not null default now()
);
alter table public.verification_details enable row level security;
revoke all on public.verification_details from public,anon,authenticated;
grant select on public.verification_details to authenticated;
create policy verification_details_read on public.verification_details for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())) or exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create trigger nargis_active_actor before insert or update or delete on public.verification_details for each row execute function nargis_private.require_active_actor();
create trigger nargis_daily_verification_write before insert or update on public.verification_details for each row execute function nargis_private.limit_daily_write('5');
create function nargis_private.submit_verification(p_business uuid,p_method text,p_note text,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare old_status text; old_revision bigint;
begin
 if auth.uid() is null or exists(select 1 from nargis_private.account_controls c where c.user_id=auth.uid() and c.suspended) then raise exception 'not authorized' using errcode='42501'; end if;
 if p_method is null or p_method not in ('public_contact','public_store','professional_reference') or p_note is null or char_length(trim(p_note)) not between 10 and 500 or p_revision is null then raise exception 'invalid evidence'; end if;
 perform 1 from public.businesses b where b.id=p_business and b.owner_id=auth.uid() and b.status='approved' and not b.paused for update;
 if not found then raise exception 'not authorized' using errcode='42501'; end if;
 select v.status,v.review_revision into old_status,old_revision from public.business_verifications v where v.business_id=p_business for update;
 if coalesce(old_revision,0)<>p_revision or (old_status is not null and old_status not in ('pending','rejected')) then return false; end if;
 insert into public.verification_details(business_id,method,note) values(p_business,p_method,trim(p_note)) on conflict(business_id) do update set method=excluded.method,note=excluded.note,updated_at=now();
 if old_status is null then insert into public.business_verifications(business_id) values(p_business);
 else update public.business_verifications set status='pending' where business_id=p_business; end if;
 return true;
end $$;
revoke insert(business_id) on public.business_verifications from authenticated;
drop policy verification_resubmit_owner on public.business_verifications;
create function nargis_private.require_verification_details() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='approved' and old.status is distinct from new.status and not exists(select 1 from public.verification_details d where d.business_id=new.business_id) then raise exception 'verification details required' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.require_verification_details() from public,anon,authenticated;
create trigger nargis_verification_details_required before update on public.business_verifications for each row execute function nargis_private.require_verification_details();

revoke all on function nargis_private.my_account_control() from public,anon,authenticated;
grant execute on function nargis_private.my_account_control() to authenticated;
create function public.my_account_control() returns table(suspended boolean,reason text) language sql security invoker set search_path='' as $$ select * from nargis_private.my_account_control() $$;
revoke all on function public.my_account_control() from public,anon,authenticated;
grant execute on function public.my_account_control() to authenticated;

revoke all on function nargis_private.admin_accounts(text,integer) from public,anon,authenticated;
grant execute on function nargis_private.admin_accounts(text,integer) to authenticated;
create function public.admin_accounts(p_query text,p_offset integer) returns table(user_id uuid,email text,display_name text,confirmed boolean,suspended boolean,reason text,revision bigint,is_admin boolean,protected boolean) language sql security invoker set search_path='' as $$ select * from nargis_private.admin_accounts(p_query,p_offset) $$;
revoke all on function public.admin_accounts(text,integer) from public,anon,authenticated;
grant execute on function public.admin_accounts(text,integer) to authenticated;

revoke all on function nargis_private.set_account_control(uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.set_account_control(uuid,boolean,text,bigint) to authenticated;
create function public.set_account_control(p_user uuid,p_suspended boolean,p_reason text,p_revision bigint) returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_account_control(p_user,p_suspended,p_reason,p_revision) $$;
revoke all on function public.set_account_control(uuid,boolean,text,bigint) from public,anon,authenticated;
grant execute on function public.set_account_control(uuid,boolean,text,bigint) to authenticated;

revoke all on function nargis_private.account_control_history(uuid,integer) from public,anon,authenticated;
grant execute on function nargis_private.account_control_history(uuid,integer) to authenticated;
create function public.account_control_history(p_user uuid,p_offset integer) returns table(suspended boolean,reason text,created_at timestamptz) language sql security invoker set search_path='' as $$ select * from nargis_private.account_control_history(p_user,p_offset) $$;
revoke all on function public.account_control_history(uuid,integer) from public,anon,authenticated;
grant execute on function public.account_control_history(uuid,integer) to authenticated;

revoke all on function nargis_private.submit_verification(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.submit_verification(uuid,text,text,bigint) to authenticated;
create function public.submit_verification(p_business uuid,p_method text,p_note text,p_revision bigint) returns boolean language sql security invoker set search_path='' as $$ select nargis_private.submit_verification(p_business,p_method,p_note,p_revision) $$;
revoke all on function public.submit_verification(uuid,text,text,bigint) from public,anon,authenticated;
grant execute on function public.submit_verification(uuid,text,text,bigint) to authenticated;
