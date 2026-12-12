-- Recorded migration; already applied to the development database. Do not apply again.
create table public.catalog_items (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 kind text not null check(kind in ('product','menu','service')), name text not null check(char_length(trim(name)) between 2 and 100),
 description text not null default '' check(char_length(description)<=500), price numeric(12,2) check(price>=0), available boolean not null default true,
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')), created_at timestamptz not null default now());
create table public.offers (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 2 and 100), description text not null check(char_length(trim(description)) between 5 and 500),
 price numeric(12,2) not null check(price>=0), old_price numeric(12,2) check(old_price>price),
 starts_at timestamptz not null default now(), ends_at timestamptz not null check(ends_at>starts_at),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')), created_at timestamptz not null default now());
create index catalog_business_idx on public.catalog_items(business_id);
create index catalog_discovery_idx on public.catalog_items(status,available,created_at desc);
create index offers_business_idx on public.offers(business_id);
create index offers_discovery_idx on public.offers(status,ends_at,starts_at);
alter table public.catalog_items enable row level security;
alter table public.offers enable row level security;
revoke all on public.catalog_items,public.offers from public,anon,authenticated;
grant select on public.catalog_items,public.offers to anon,authenticated;
grant insert(business_id,kind,name,description,price,available), update(kind,name,description,price,available,status) on public.catalog_items to authenticated;
grant insert(business_id,title,description,price,old_price,starts_at,ends_at), update(title,description,price,old_price,starts_at,ends_at,status) on public.offers to authenticated;
create policy catalog_public on public.catalog_items for select to anon,authenticated using(status='approved' and available and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy offers_public on public.offers for select to anon,authenticated using(status='approved' and starts_at<=now() and ends_at>now() and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy catalog_items_owner_read on public.catalog_items for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy catalog_items_admin_read on public.catalog_items for select to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy catalog_items_owner_insert on public.catalog_items for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy catalog_items_owner_update on public.catalog_items for update to authenticated using(status<>'suspended' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved')) with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy catalog_items_admin_update on public.catalog_items for update to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy offers_owner_read on public.offers for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy offers_admin_read on public.offers for select to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create policy offers_owner_insert on public.offers for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy offers_owner_update on public.offers for update to authenticated using(status<>'suspended' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved')) with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy offers_admin_update on public.offers for update to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
