-- STAGED ONLY: apply once in development after N11, during integration acceptance.
-- No earlier migration is replayed. No real data seeded.

alter table public.businesses
 add column public_location text check(char_length(public_location)<=120),
 add column hours_text text check(char_length(hours_text)<=120),
 add column service_mode text not null default 'contact' check(service_mode in ('contact','visit','delivery','home_visit','appointment'));
grant select(public_location,hours_text,service_mode) on public.businesses to anon,authenticated;
grant insert(public_location,hours_text,service_mode), update(public_location,hours_text,service_mode) on public.businesses to authenticated;
-- Existing RLS sends merchant edits to review; no extra write privileges on status or owner.
create table public.business_availability (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 state text not null check(state in ('available','busy','unavailable')),
 expires_at timestamptz not null,
 updated_at timestamptz not null default now()
);
alter table public.business_availability enable row level security;
revoke all on public.business_availability from public,anon,authenticated;
grant select on public.business_availability to anon,authenticated;
grant insert(business_id,state,expires_at), update(state,expires_at) on public.business_availability to authenticated;
create policy availability_public on public.business_availability for select to anon,authenticated using(expires_at>now() and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy availability_owner_read on public.business_availability for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy availability_owner_insert on public.business_availability for insert to authenticated with check(expires_at>now() and expires_at<=now()+interval '8 hours' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy availability_owner_update on public.business_availability for update to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved')) with check(expires_at>now() and expires_at<=now()+interval '8 hours' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create function nargis_private.stamp_availability() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at:=now(); return new; end $$;
revoke all on function nargis_private.stamp_availability() from public,anon,authenticated;
create trigger availability_stamp before update on public.business_availability for each row execute function nargis_private.stamp_availability();
create trigger availability_insert_limit before insert on public.business_availability for each row execute function nargis_private.limit_daily_write('30');
create trigger availability_update_limit before update on public.business_availability for each row execute function nargis_private.limit_daily_write('30');
create index availability_discovery_idx on public.business_availability(state,expires_at);
create index business_discovery_page_idx on public.businesses(status,area_id,category_id,created_at desc,id desc);
create index reply_inbox_idx on public.request_replies(business_id,created_at desc,id desc);
create index favorites_page_idx on public.favorites(user_id,created_at desc,business_id);
