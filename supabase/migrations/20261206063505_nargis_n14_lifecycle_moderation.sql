-- STAGED ONLY: apply after N12 and N13 during integration. Never replay applied migrations.

alter table public.businesses add column paused boolean not null default false;
grant select(paused) on public.businesses to anon,authenticated;
-- Pausing does not override moderation status. Public visibility disappears through existing parent-business RLS.
alter policy businesses_public_read on public.businesses using(status='approved' and not paused);
create function nargis_private.set_business_pause(p_business uuid,p_paused boolean,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_paused is null then raise exception 'not authorized' using errcode='42501'; end if;
 update public.businesses set paused=p_paused where id=p_business and owner_id=auth.uid() and status='approved' and review_revision=p_revision and paused is distinct from p_paused;
 return found;
end $$;
revoke all on function nargis_private.set_business_pause(uuid,boolean,bigint) from public,anon,authenticated;
grant execute on function nargis_private.set_business_pause(uuid,boolean,bigint) to authenticated;
create function public.set_business_pause(p_business uuid,p_paused boolean,p_revision bigint) returns boolean language sql security invoker set search_path='' as $$ select nargis_private.set_business_pause(p_business,p_paused,p_revision) $$;
revoke all on function public.set_business_pause(uuid,boolean,bigint) from public,anon,authenticated;
grant execute on function public.set_business_pause(uuid,boolean,bigint) to authenticated;
-- Seven-day structured hours, one interval per day; overnight is supported (end < start).
create function nargis_private.valid_weekly_hours(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare d jsonb; begin
 if p is null then return true; end if;
 if jsonb_typeof(p)<>'array' then return false; end if;
 if jsonb_array_length(p)<>7 then return false; end if;
 for d in select value from jsonb_array_elements(p) loop
  if jsonb_typeof(d)<>'object' or jsonb_typeof(d->'closed') is distinct from 'boolean' then return false; end if;
  if (d->>'closed')::boolean then
   if d <> '{"closed":true}'::jsonb then return false; end if;
  else
   if coalesce(d->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(d->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or d->>'open'=d->>'close' then return false; end if;
   if d <> jsonb_build_object('closed',false,'open',d->>'open','close',d->>'close') then return false; end if;
  end if;
 end loop; return true;
end $$;
revoke all on function nargis_private.valid_weekly_hours(jsonb) from public,anon,authenticated;
grant execute on function nargis_private.valid_weekly_hours(jsonb) to authenticated;
alter table public.businesses add column weekly_hours jsonb check(nargis_private.valid_weekly_hours(weekly_hours));
grant select(weekly_hours) on public.businesses to anon,authenticated;
grant update(weekly_hours) on public.businesses to authenticated;
-- Moderation reasons: require explanation for rejection/suspension, clear on approval or resubmission.
create function nargis_private.guard_review_reason() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status then
  if new.status in ('rejected','suspended','dismissed') then
   if not exists(select 1 from public.admin_members where user_id=auth.uid()) or new.review_reason is null or char_length(trim(new.review_reason)) not between 5 and 500 then raise exception 'moderation reason required' using errcode='23514'; end if;
  else new.review_reason:=null; end if;
 elsif new.review_reason is distinct from old.review_reason then raise exception 'reason requires status transition' using errcode='23514';
 end if; return new;
end $$;
revoke all on function nargis_private.guard_review_reason() from public,anon,authenticated;
alter table public.businesses add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.businesses to authenticated;
create trigger nargis_review_reason before update on public.businesses for each row execute function nargis_private.guard_review_reason();
alter table public.catalog_items add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.catalog_items to authenticated;
create trigger nargis_review_reason before update on public.catalog_items for each row execute function nargis_private.guard_review_reason();
alter table public.offers add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.offers to authenticated;
create trigger nargis_review_reason before update on public.offers for each row execute function nargis_private.guard_review_reason();
alter table public.community_posts add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.community_posts to authenticated;
create trigger nargis_review_reason before update on public.community_posts for each row execute function nargis_private.guard_review_reason();
alter table public.request_replies add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.request_replies to authenticated;
create trigger nargis_review_reason before update on public.request_replies for each row execute function nargis_private.guard_review_reason();
alter table public.business_verifications add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.business_verifications to authenticated;
create trigger nargis_review_reason before update on public.business_verifications for each row execute function nargis_private.guard_review_reason();
alter table public.reports add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.reports to authenticated;
create trigger nargis_review_reason before update on public.reports for each row execute function nargis_private.guard_review_reason();
alter table public.loyalty_programs add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.loyalty_programs to authenticated;
create trigger nargis_review_reason before update on public.loyalty_programs for each row execute function nargis_private.guard_review_reason();
alter table public.group_campaigns add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.group_campaigns to authenticated;
create trigger nargis_review_reason before update on public.group_campaigns for each row execute function nargis_private.guard_review_reason();
alter table public.entity_photos add column review_reason text check(char_length(review_reason)<=500);
grant select(review_reason),update(review_reason) on public.entity_photos to authenticated;
create trigger nargis_review_reason before update on public.entity_photos for each row execute function nargis_private.guard_review_reason();
-- Appeals reference an exact reviewed version, and only owners may create them.
create function nargis_private.can_appeal(t text,k uuid,r bigint) returns boolean language plpgsql stable security definer set search_path='' as $$
declare ok boolean:=false; uid uuid:=auth.uid();
begin
 if uid is null then return false; end if;
 case t
 when 'businesses' then select exists(select 1 from public.businesses b where b.id=k and b.owner_id=uid and b.review_revision=r and b.status in ('rejected','suspended')) into ok;
 when 'community_posts' then select exists(select 1 from public.community_posts p where p.id=k and p.author_id=uid and p.review_revision=r and p.status in ('rejected','suspended')) into ok;
 when 'entity_photos' then select exists(select 1 from public.entity_photos p left join public.businesses b on b.id=p.business_id left join public.community_posts c on c.id=p.post_id where p.id=k and (b.owner_id=uid or c.author_id=uid) and p.review_revision=r and p.status in ('rejected','suspended')) into ok;
 when 'catalog_items','offers','request_replies','business_verifications','loyalty_programs','group_campaigns' then
  execute format('select exists(select 1 from public.%I x join public.businesses b on b.id=x.business_id where x.%I=$1 and b.owner_id=$2 and x.review_revision=$3 and x.status in (''rejected'',''suspended''))',t,case when t='business_verifications' then 'business_id' else 'id' end) into ok using k,uid,r;
 else return false;
 end case; return ok;
end $$;
revoke all on function nargis_private.can_appeal(text,uuid,bigint) from public,anon,authenticated;
grant execute on function nargis_private.can_appeal(text,uuid,bigint) to authenticated;
create table public.moderation_appeals (
 id uuid primary key default gen_random_uuid(), requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 entity_type text not null check(entity_type in ('businesses','community_posts','entity_photos','catalog_items','offers','request_replies','business_verifications','loyalty_programs','group_campaigns')),
 entity_id uuid not null, revision bigint not null check(revision>0), message text not null check(char_length(trim(message)) between 5 and 500),
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 response text check(char_length(trim(response)) between 5 and 500), created_at timestamptz not null default now(),
 unique(requester_id,entity_type,entity_id,revision), check(status not in ('accepted','declined') or response is not null));
create table public.account_requests (
 id uuid primary key default gen_random_uuid(), requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('export','closure')), message text not null default '' check(char_length(message)<=500),
 status text not null default 'pending' check(status in ('pending','accepted','declined','cancelled')),
 response text check(char_length(trim(response)) between 5 and 500), created_at timestamptz not null default now(),
 check(status not in ('accepted','declined') or response is not null));
create unique index account_request_open_idx on public.account_requests(requester_id,kind) where status='pending';
alter table public.moderation_appeals enable row level security;
revoke all on public.moderation_appeals from public,anon,authenticated;
grant select,update(status,response) on public.moderation_appeals to authenticated;
create policy moderation_appeals_read on public.moderation_appeals for select to authenticated using(requester_id=(select auth.uid()) or exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy moderation_appeals_cancel on public.moderation_appeals for update to authenticated using(requester_id=(select auth.uid()) and status='pending') with check(requester_id=(select auth.uid()) and status='cancelled' and response is null);
create policy moderation_appeals_admin_decide on public.moderation_appeals for update to authenticated using(status='pending' and exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(status in ('accepted','declined') and response is not null and exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create index moderation_appeals_queue_idx on public.moderation_appeals(status,created_at desc,id desc);
create index moderation_appeals_user_idx on public.moderation_appeals(requester_id,created_at desc);
create trigger nargis_audit_status after update of status on public.moderation_appeals for each row execute function nargis_private.record_moderation();
create trigger nargis_daily_insert_limit before insert on public.moderation_appeals for each row execute function nargis_private.limit_daily_write('5');
alter table public.account_requests enable row level security;
revoke all on public.account_requests from public,anon,authenticated;
grant select,update(status,response) on public.account_requests to authenticated;
create policy account_requests_read on public.account_requests for select to authenticated using(requester_id=(select auth.uid()) or exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy account_requests_cancel on public.account_requests for update to authenticated using(requester_id=(select auth.uid()) and status='pending') with check(requester_id=(select auth.uid()) and status='cancelled' and response is null);
create policy account_requests_admin_decide on public.account_requests for update to authenticated using(status='pending' and exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(status in ('accepted','declined') and response is not null and exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create index account_requests_queue_idx on public.account_requests(status,created_at desc,id desc);
create index account_requests_user_idx on public.account_requests(requester_id,created_at desc);
create trigger nargis_audit_status after update of status on public.account_requests for each row execute function nargis_private.record_moderation();
create trigger nargis_daily_insert_limit before insert on public.account_requests for each row execute function nargis_private.limit_daily_write('5');
grant insert(entity_type,entity_id,revision,message) on public.moderation_appeals to authenticated;
create policy appeals_create on public.moderation_appeals for insert to authenticated with check(requester_id=(select auth.uid()) and status='pending' and nargis_private.can_appeal(entity_type,entity_id,revision));
grant insert(kind,message) on public.account_requests to authenticated;
create policy account_request_create on public.account_requests for insert to authenticated with check(requester_id=(select auth.uid()) and status='pending');
-- Admin summary: invoker, no bypass; explicit authorization and exact counts.
create function public.admin_queue_counts() returns table(entity_type text,total bigint) language sql stable security invoker set search_path='' as $$
 select q.* from (
 select 'businesses'::text,count(*) from public.businesses where status='pending' union all
 select 'catalog_items'::text,count(*) from public.catalog_items where status='pending' union all
 select 'offers'::text,count(*) from public.offers where status='pending' union all
 select 'community_posts'::text,count(*) from public.community_posts where status='pending' union all
 select 'request_replies'::text,count(*) from public.request_replies where status='pending' union all
 select 'business_verifications'::text,count(*) from public.business_verifications where status='pending' union all
 select 'reports'::text,count(*) from public.reports where status='pending' union all
 select 'loyalty_programs'::text,count(*) from public.loyalty_programs where status='pending' union all
 select 'group_campaigns'::text,count(*) from public.group_campaigns where status='pending' union all
 select 'entity_photos'::text,count(*) from public.entity_photos where status='pending' union all
 select 'moderation_appeals'::text,count(*) from public.moderation_appeals where status='pending' union all
 select 'account_requests'::text,count(*) from public.account_requests where status='pending'
 ) q where exists(select 1 from public.admin_members where user_id=(select auth.uid())) $$;
revoke all on function public.admin_queue_counts() from public,anon,authenticated;
grant execute on function public.admin_queue_counts() to authenticated;
