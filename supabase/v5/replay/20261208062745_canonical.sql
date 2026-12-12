create table public.areas (id text primary key, name text not null, feddans integer not null check(feddans>0));
create table public.categories (id text primary key, name text not null, business_enabled boolean not null default false);
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text not null check(char_length(trim(display_name)) between 2 and 60), area_id text references public.areas(id), created_at timestamptz not null default now());
create table public.admin_members (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table public.businesses (id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade, name text not null check(char_length(trim(name)) between 2 and 80), description text not null check(char_length(trim(description)) between 5 and 500), category_id text not null references public.categories(id), area_id text not null references public.areas(id), public_phone text not null check(public_phone ~ '^01[0125][0-9]{8}$'), contact_consent boolean not null check(contact_consent), status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')), created_at timestamptz not null default now());
create table public.favorites (user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, business_id uuid not null references public.businesses(id) on delete cascade, created_at timestamptz not null default now(), primary key(user_id,business_id));
insert into public.areas values ('n1','النرجس 1',645),('n2','النرجس 2',309);
insert into public.categories values ('shops','المحلات',true),('food','أكل بيتي',true),('offers','العروض',false),('services','الصنايعية',true),('homebiz','مشروعات منزلية',true),('requests','مين عنده؟',false),('delivery','التوصيل',true),('used','سوق المستعمل',false),('news','أخبار المنطقة',false),('lost','المفقودات',false),('jobs','الوظائف',false),('property','العقارات',true),('health','الأطباء',true),('education','التعليم',true),('community','مبادرات الجيران',false);
create index businesses_owner_idx on public.businesses(owner_id);
create index businesses_discovery_idx on public.businesses(status,area_id,category_id);
create index businesses_category_idx on public.businesses(category_id);
create index businesses_area_idx on public.businesses(area_id);
create index profiles_area_idx on public.profiles(area_id);
create index favorites_business_idx on public.favorites(business_id);
alter table public.areas enable row level security;
alter table public.categories enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_members enable row level security;
alter table public.businesses enable row level security;
alter table public.favorites enable row level security;
revoke all on public.areas, public.categories, public.profiles, public.admin_members, public.businesses, public.favorites from public, anon, authenticated;
grant select on public.areas,public.categories to anon,authenticated;
grant select,insert(id,display_name,area_id),update(display_name,area_id) on public.profiles to authenticated;
grant select(user_id) on public.admin_members to authenticated;
grant select(id,name,description,category_id,area_id,public_phone,status,created_at) on public.businesses to anon;
grant select on public.businesses to authenticated;
grant insert(name,description,category_id,area_id,public_phone,contact_consent),update(name,description,category_id,area_id,public_phone,contact_consent,status) on public.businesses to authenticated;
grant select,insert(business_id),delete on public.favorites to authenticated;
create policy areas_read on public.areas for select to anon,authenticated using(true);
create policy categories_read on public.categories for select to anon,authenticated using(true);
create policy profile_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profile_insert on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy profile_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy admin_self_read on public.admin_members for select to authenticated using(user_id=(select auth.uid()));
create policy businesses_public_read on public.businesses for select to anon,authenticated using(status='approved');
create policy businesses_owner_read on public.businesses for select to authenticated using(owner_id=(select auth.uid()));
create policy businesses_admin_read on public.businesses for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy businesses_owner_insert on public.businesses for insert to authenticated with check(owner_id=(select auth.uid()) and status='pending' and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled));
create policy businesses_owner_update on public.businesses for update to authenticated using(owner_id=(select auth.uid()) and status in ('pending','approved','rejected')) with check(owner_id=(select auth.uid()) and status='pending' and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled));
create policy businesses_admin_update on public.businesses for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())) and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled));
create policy favorites_read on public.favorites for select to authenticated using(user_id=(select auth.uid()));
create policy favorites_insert on public.favorites for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy favorites_delete on public.favorites for delete to authenticated using(user_id=(select auth.uid()));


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


create table public.community_posts (
 id uuid primary key default gen_random_uuid(), author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('request','urgent_service','news','lost','found','used')),
 area_id text not null references public.areas(id), title text not null check(char_length(trim(title)) between 2 and 100),
 description text not null check(char_length(trim(description)) between 5 and 1000),
 price numeric(12,2) check(price>=0 and kind='used'), source text check(char_length(source)<=300),
 contact_phone text check(contact_phone ~ '^01[0125][0-9]{8}$' and kind in ('lost','found','used')),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 closed boolean not null default false, created_at timestamptz not null default now(),
 check(kind<>'news' or nullif(trim(source),'') is not null));
create table public.request_replies (
 id uuid primary key default gen_random_uuid(), post_id uuid not null references public.community_posts(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 message text not null check(char_length(trim(message)) between 5 and 500), price numeric(12,2) check(price>=0),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')), created_at timestamptz not null default now(),
 unique(post_id,business_id));
create index community_feed_idx on public.community_posts(kind,area_id,status,closed,created_at desc);
create index community_author_idx on public.community_posts(author_id);
create index community_area_idx on public.community_posts(area_id);
create index replies_business_idx on public.request_replies(business_id);
alter table public.community_posts enable row level security;
alter table public.request_replies enable row level security;
revoke all on public.community_posts,public.request_replies from public,anon,authenticated;
grant select(id,kind,area_id,title,description,price,source,contact_phone,status,closed,created_at) on public.community_posts to anon;
grant select on public.community_posts to authenticated;
grant insert(kind,area_id,title,description,price,source,contact_phone),update(kind,area_id,title,description,price,source,contact_phone,status,closed) on public.community_posts to authenticated;
grant select,insert(post_id,business_id,message,price),update(message,price,status) on public.request_replies to authenticated;
create policy community_public on public.community_posts for select to anon,authenticated using(status='approved' and not closed);
create policy community_owner_read on public.community_posts for select to authenticated using(author_id=(select auth.uid()));
create policy community_admin_read on public.community_posts for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy community_owner_insert on public.community_posts for insert to authenticated with check(author_id=(select auth.uid()) and status='pending' and not closed);
create policy community_owner_update on public.community_posts for update to authenticated using(author_id=(select auth.uid()) and status<>'suspended') with check(author_id=(select auth.uid()) and status='pending');
create policy community_admin_update on public.community_posts for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy reply_merchant_read on public.request_replies for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy reply_resident_read on public.request_replies for select to authenticated using(status='approved' and exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status='approved') and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy reply_admin_read on public.request_replies for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy reply_merchant_insert on public.request_replies for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved') and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())));
create policy reply_merchant_update on public.request_replies for update to authenticated using(status<>'suspended' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved')) with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved') and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.kind in ('request','urgent_service')));
create policy reply_admin_update on public.request_replies for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));


create table public.business_verifications (business_id uuid primary key references public.businesses(id) on delete cascade,status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),created_at timestamptz not null default now());
create table public.reports (id uuid primary key default gen_random_uuid(),reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,business_id uuid references public.businesses(id) on delete cascade,post_id uuid references public.community_posts(id) on delete cascade,offer_id uuid references public.offers(id) on delete cascade,catalog_id uuid references public.catalog_items(id) on delete cascade,reason text not null check(char_length(trim(reason)) between 5 and 500),status text not null default 'pending' check(status in ('pending','resolved','dismissed')),created_at timestamptz not null default now(),check(num_nonnulls(business_id,post_id,offer_id,catalog_id)=1));
create table public.business_events (business_id uuid not null references public.businesses(id) on delete cascade,visitor_id uuid not null default auth.uid() references auth.users(id) on delete cascade,event text not null check(event in ('view','contact','catalog')),day date not null default current_date,primary key(business_id,visitor_id,event,day));
create table public.loyalty_programs (id uuid primary key default gen_random_uuid(),business_id uuid not null unique references public.businesses(id) on delete cascade,reward text not null check(char_length(trim(reward)) between 2 and 120),target integer not null check(target between 2 and 30),status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),created_at timestamptz not null default now());
create table public.loyalty_members (id uuid primary key default gen_random_uuid(),program_id uuid not null references public.loyalty_programs(id) on delete cascade,resident_id uuid not null default auth.uid() references auth.users(id) on delete cascade,balance integer not null default 0 check(balance>=0),created_at timestamptz not null default now(),unique(program_id,resident_id));
create table public.loyalty_events (id uuid primary key default gen_random_uuid(),member_id uuid not null references public.loyalty_members(id) on delete cascade,action text not null check(action in ('stamp','redeem')),delta integer not null default 0,created_at timestamptz not null default now());
create table public.group_campaigns (id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id) on delete cascade,title text not null check(char_length(trim(title)) between 2 and 100),description text not null check(char_length(trim(description)) between 5 and 500),price numeric(12,2) not null check(price>=0),target integer not null check(target between 2 and 500),ends_at timestamptz not null,joined_count integer not null default 0 check(joined_count>=0),status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),created_at timestamptz not null default now(),check(ends_at>created_at));
create table public.group_members (campaign_id uuid not null references public.group_campaigns(id) on delete cascade,resident_id uuid not null default auth.uid() references auth.users(id) on delete cascade,created_at timestamptz not null default now(),primary key(campaign_id,resident_id));
create schema if not exists nargis_private;
revoke all on schema nargis_private from public,anon,authenticated;
alter table public.business_verifications enable row level security;
revoke all on public.business_verifications from public,anon,authenticated;
alter table public.reports enable row level security;
revoke all on public.reports from public,anon,authenticated;
alter table public.business_events enable row level security;
revoke all on public.business_events from public,anon,authenticated;
alter table public.loyalty_programs enable row level security;
revoke all on public.loyalty_programs from public,anon,authenticated;
alter table public.loyalty_members enable row level security;
revoke all on public.loyalty_members from public,anon,authenticated;
alter table public.loyalty_events enable row level security;
revoke all on public.loyalty_events from public,anon,authenticated;
alter table public.group_campaigns enable row level security;
revoke all on public.group_campaigns from public,anon,authenticated;
alter table public.group_members enable row level security;
revoke all on public.group_members from public,anon,authenticated;
grant select on public.business_verifications,public.loyalty_programs,public.group_campaigns to anon,authenticated;
grant insert(business_id) on public.business_verifications to authenticated;
grant update(status) on public.business_verifications to authenticated;
grant select,insert(business_id,post_id,offer_id,catalog_id,reason),update(status) on public.reports to authenticated;
grant select,insert(business_id,event) on public.business_events to authenticated;
grant insert(business_id,reward,target),update(status) on public.loyalty_programs to authenticated;
grant select,insert(program_id) on public.loyalty_members to authenticated;
grant select,insert(member_id,action) on public.loyalty_events to authenticated;
grant insert(business_id,title,description,price,target,ends_at),update(status) on public.group_campaigns to authenticated;
grant select,insert(campaign_id),delete on public.group_members to authenticated;
create policy business_verifications_public on public.business_verifications for select to anon,authenticated using(status='approved' and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy business_verifications_owner on public.business_verifications for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy business_verifications_admin_read on public.business_verifications for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy business_verifications_create on public.business_verifications for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy business_verifications_admin_update on public.business_verifications for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy loyalty_programs_public on public.loyalty_programs for select to anon,authenticated using(status='approved' and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy loyalty_programs_owner on public.loyalty_programs for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy loyalty_programs_admin_read on public.loyalty_programs for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy loyalty_programs_create on public.loyalty_programs for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved'));
create policy loyalty_programs_admin_update on public.loyalty_programs for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy group_campaigns_public on public.group_campaigns for select to anon,authenticated using(status='approved' and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));
create policy group_campaigns_owner on public.group_campaigns for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy group_campaigns_admin_read on public.group_campaigns for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy group_campaigns_create on public.group_campaigns for insert to authenticated with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved') and ends_at>now());
create policy group_campaigns_admin_update on public.group_campaigns for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy reports_read on public.reports for select to authenticated using(reporter_id=(select auth.uid()) or exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy reports_create on public.reports for insert to authenticated with check(reporter_id=(select auth.uid()) and status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.status='approved') or exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed) or exists(select 1 from public.offers o where o.id=offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now()) or exists(select 1 from public.catalog_items c where c.id=catalog_id and c.status='approved' and c.available)));
create policy reports_admin_update on public.reports for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy events_read on public.business_events for select to authenticated using(visitor_id=(select auth.uid()) or exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())));
create policy events_insert on public.business_events for insert to authenticated with check(visitor_id=(select auth.uid()) and day=current_date and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved' and b.owner_id<>(select auth.uid())));
create policy loyalty_member_read on public.loyalty_members for select to authenticated using(resident_id=(select auth.uid()) or exists(select 1 from public.loyalty_programs p join public.businesses b on b.id=p.business_id where p.id=program_id and b.owner_id=(select auth.uid())));
create policy loyalty_member_join on public.loyalty_members for insert to authenticated with check(resident_id=(select auth.uid()) and balance=0 and exists(select 1 from public.loyalty_programs p join public.businesses b on b.id=p.business_id where p.id=program_id and p.status='approved' and b.status='approved' and b.owner_id<>(select auth.uid())));
create policy loyalty_event_read on public.loyalty_events for select to authenticated using(exists(select 1 from public.loyalty_members m where m.id=member_id));
create policy loyalty_event_issue on public.loyalty_events for insert to authenticated with check(exists(select 1 from public.loyalty_members m join public.loyalty_programs p on p.id=m.program_id join public.businesses b on b.id=p.business_id where m.id=member_id and p.status='approved' and b.status='approved' and b.owner_id=(select auth.uid())));
create policy group_member_read on public.group_members for select to authenticated using(resident_id=(select auth.uid()) or exists(select 1 from public.group_campaigns g join public.businesses b on b.id=g.business_id where g.id=campaign_id and b.owner_id=(select auth.uid())));
create policy group_member_join on public.group_members for insert to authenticated with check(resident_id=(select auth.uid()) and exists(select 1 from public.group_campaigns g join public.businesses b on b.id=g.business_id where g.id=campaign_id and g.status='approved' and g.ends_at>now() and b.status='approved' and b.owner_id<>(select auth.uid())));
create policy group_member_leave on public.group_members for delete to authenticated using(resident_id=(select auth.uid()) and exists(select 1 from public.group_campaigns g where g.id=campaign_id and g.status='approved' and g.ends_at>now()));
create function nargis_private.apply_loyalty_event() returns trigger language plpgsql security definer set search_path='' as $$
declare goal integer; current_balance integer;
begin
 select m.balance,p.target into current_balance,goal from public.loyalty_members m join public.loyalty_programs p on p.id=m.program_id join public.businesses b on b.id=p.business_id where m.id=new.member_id and p.status='approved' and b.status='approved' and b.owner_id=auth.uid() for update of m;
 if not found then raise exception 'invalid loyalty membership'; end if;
 new.delta:=case when new.action='stamp' then 1 else -goal end;
 if current_balance+new.delta<0 then raise exception 'insufficient stamps'; end if;
 update public.loyalty_members set balance=balance+new.delta where id=new.member_id;
 return new;
end $$;
revoke all on function nargis_private.apply_loyalty_event() from public,anon,authenticated;
create trigger loyalty_event_apply before insert on public.loyalty_events for each row execute function nargis_private.apply_loyalty_event();
create function nargis_private.sync_group_count() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
 update public.group_campaigns g set joined_count=joined_count+1 where g.id=new.campaign_id and g.status='approved' and g.ends_at>now() and exists(select 1 from public.businesses b where b.id=g.business_id and b.status='approved');
 if not found then raise exception 'campaign unavailable'; end if; return new;
 else
 update public.group_campaigns set joined_count=joined_count-1 where id=old.campaign_id; return old;
 end if;
end $$;
revoke all on function nargis_private.sync_group_count() from public,anon,authenticated;
create trigger group_count_sync after insert or delete on public.group_members for each row execute function nargis_private.sync_group_count();
create index reports_reporter_idx on public.reports(reporter_id);
create index reports_business_idx on public.reports(business_id);
create index reports_post_idx on public.reports(post_id);
create index reports_offer_idx on public.reports(offer_id);
create index reports_catalog_idx on public.reports(catalog_id);
create index events_visitor_idx on public.business_events(visitor_id);
create index loyalty_resident_idx on public.loyalty_members(resident_id);
create index loyalty_event_member_idx on public.loyalty_events(member_id);
create index group_business_idx on public.group_campaigns(business_id);
create index group_resident_idx on public.group_members(resident_id);


create table public.moderation_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 entity_type text not null, entity_id text not null,
 previous_status text not null, new_status text not null,
 created_at timestamptz not null default now()
);
alter table public.moderation_audit enable row level security;
revoke all on public.moderation_audit from public,anon,authenticated;
grant select on public.moderation_audit to authenticated;
create policy moderation_audit_admin_read on public.moderation_audit for select to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
create index moderation_audit_created_idx on public.moderation_audit(created_at desc,id desc);
create index moderation_audit_actor_idx on public.moderation_audit(actor_id);
create function nargis_private.record_moderation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status then
 insert into public.moderation_audit(actor_id,entity_type,entity_id,previous_status,new_status)
 values(auth.uid(),tg_table_name,coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'business_id'),old.status,new.status);
 end if;
 return new;
end $$;
revoke all on function nargis_private.record_moderation() from public,anon,authenticated;
create trigger nargis_audit_status after update of status on public.businesses for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.catalog_items for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.offers for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.community_posts for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.request_replies for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.business_verifications for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.reports for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.loyalty_programs for each row execute function nargis_private.record_moderation();
create trigger nargis_audit_status after update of status on public.group_campaigns for each row execute function nargis_private.record_moderation();
create table nargis_private.daily_write_limits (
 user_id uuid not null references auth.users(id) on delete cascade, scope text not null, day date not null, used integer not null check(used>0), primary key(user_id,scope,day)
);
alter table nargis_private.daily_write_limits enable row level security;
revoke all on nargis_private.daily_write_limits from public,anon,authenticated;
create function nargis_private.limit_daily_write() returns trigger language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); n integer;
begin
 if caller is null then return new; end if;
 insert into nargis_private.daily_write_limits as q(user_id,scope,day,used) values(caller,tg_table_name,(now() at time zone 'Africa/Cairo')::date,1)
 on conflict(user_id,scope,day) do update set used=q.used+1 returning used into n;
 if n>tg_argv[0]::integer then raise exception 'daily write limit exceeded' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.limit_daily_write() from public,anon,authenticated;
create trigger nargis_daily_insert_limit before insert on public.businesses for each row execute function nargis_private.limit_daily_write('5');
create trigger nargis_daily_insert_limit before insert on public.community_posts for each row execute function nargis_private.limit_daily_write('12');
create trigger nargis_daily_insert_limit before insert on public.request_replies for each row execute function nargis_private.limit_daily_write('30');
create trigger nargis_daily_insert_limit before insert on public.reports for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_insert_limit before insert on public.catalog_items for each row execute function nargis_private.limit_daily_write('60');
create trigger nargis_daily_insert_limit before insert on public.offers for each row execute function nargis_private.limit_daily_write('20');
create trigger nargis_daily_insert_limit before insert on public.group_campaigns for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_insert_limit before insert on public.loyalty_events for each row execute function nargis_private.limit_daily_write('200');
alter policy events_read on public.business_events using(visitor_id=(select auth.uid()));
grant usage on schema nargis_private to authenticated;
create function nargis_private.merchant_metrics(p_business uuid) returns table(event text,total bigint) language plpgsql security definer stable set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.businesses b where b.id=p_business and b.owner_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 return query select e.event,count(*) from public.business_events e where e.business_id=p_business and e.day>=current_date-29 group by e.event;
end $$;
revoke all on function nargis_private.merchant_metrics(uuid) from public,anon,authenticated;
grant execute on function nargis_private.merchant_metrics(uuid) to authenticated;
create function public.merchant_metrics(p_business uuid) returns table(event text,total bigint) language sql stable security invoker set search_path='' as $$ select * from nargis_private.merchant_metrics(p_business) $$;
revoke all on function public.merchant_metrics(uuid) from public,anon,authenticated;
grant execute on function public.merchant_metrics(uuid) to authenticated;
create index business_events_metrics_idx on public.business_events(business_id,day,event);
alter policy group_campaigns_public on public.group_campaigns using(status='approved' and ends_at>now() and exists(select 1 from public.businesses b where b.id=business_id and b.status='approved'));


alter table public.community_posts drop constraint community_posts_kind_check, add constraint community_posts_kind_check check(kind in ('request','urgent_service','news','lost','found','used','job','initiative'));
alter table public.community_posts drop constraint community_posts_check1, add constraint community_posts_check1 check(contact_phone ~ '^01[0125][0-9]{8}$' and kind in ('lost','found','used','job','initiative'));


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


create table public.entity_photos (
 id uuid primary key default gen_random_uuid(),
 business_id uuid unique references public.businesses(id) on delete cascade,
 post_id uuid unique references public.community_posts(id) on delete cascade,
 image_b64 text not null check(length(image_b64) between 16 and 128000 and length(image_b64)%4=0 and image_b64 ~ '^/9j/[A-Za-z0-9+/]*={0,2}$'),
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 created_at timestamptz not null default now(),
 check(num_nonnulls(business_id,post_id)=1)
);
alter table public.entity_photos enable row level security;
revoke all on public.entity_photos from public,anon,authenticated;
grant select on public.entity_photos to anon,authenticated;
grant insert(business_id,post_id,image_b64),update(image_b64,status) on public.entity_photos to authenticated;
create policy photos_public on public.entity_photos for select to anon,authenticated using(status='approved' and (exists(select 1 from public.businesses b where b.id=business_id and b.status='approved') or exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed)));
create policy photos_owner_read on public.entity_photos for select to authenticated using(exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid())) or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid())));
create policy photos_admin_read on public.entity_photos for select to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create policy photos_owner_insert on public.entity_photos for insert to authenticated with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed)));
create policy photos_owner_update on public.entity_photos for update to authenticated using(status<>'suspended' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed))) with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed)));
create policy photos_admin_update on public.entity_photos for update to authenticated using(exists(select 1 from public.admin_members where user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members where user_id=(select auth.uid())));
create index photos_review_idx on public.entity_photos(status,created_at desc);
create trigger nargis_audit_status after update of status on public.entity_photos for each row execute function nargis_private.record_moderation();
create trigger nargis_daily_insert_limit before insert on public.entity_photos for each row execute function nargis_private.limit_daily_write('10');
create trigger nargis_daily_photo_update_limit before update of image_b64 on public.entity_photos for each row execute function nargis_private.limit_daily_write('10');


create function nargis_private.bump_review_revision() returns trigger language plpgsql set search_path='' as $$ begin new.review_revision:=old.review_revision+1; return new; end $$;
revoke all on function nargis_private.bump_review_revision() from public,anon,authenticated;
alter table public.businesses add column review_revision bigint not null default 1;
grant select(review_revision) on public.businesses to authenticated;
create trigger nargis_review_revision before update on public.businesses for each row execute function nargis_private.bump_review_revision();
alter table public.catalog_items add column review_revision bigint not null default 1;
grant select(review_revision) on public.catalog_items to authenticated;
create trigger nargis_review_revision before update on public.catalog_items for each row execute function nargis_private.bump_review_revision();
alter table public.offers add column review_revision bigint not null default 1;
grant select(review_revision) on public.offers to authenticated;
create trigger nargis_review_revision before update on public.offers for each row execute function nargis_private.bump_review_revision();
alter table public.community_posts add column review_revision bigint not null default 1;
grant select(review_revision) on public.community_posts to authenticated;
create trigger nargis_review_revision before update on public.community_posts for each row execute function nargis_private.bump_review_revision();
alter table public.request_replies add column review_revision bigint not null default 1;
grant select(review_revision) on public.request_replies to authenticated;
create trigger nargis_review_revision before update on public.request_replies for each row execute function nargis_private.bump_review_revision();
alter table public.business_verifications add column review_revision bigint not null default 1;
grant select(review_revision) on public.business_verifications to authenticated;
create trigger nargis_review_revision before update on public.business_verifications for each row execute function nargis_private.bump_review_revision();
alter table public.reports add column review_revision bigint not null default 1;
grant select(review_revision) on public.reports to authenticated;
create trigger nargis_review_revision before update on public.reports for each row execute function nargis_private.bump_review_revision();
alter table public.loyalty_programs add column review_revision bigint not null default 1;
grant select(review_revision) on public.loyalty_programs to authenticated;
create trigger nargis_review_revision before update on public.loyalty_programs for each row execute function nargis_private.bump_review_revision();
alter table public.group_campaigns add column review_revision bigint not null default 1;
grant select(review_revision) on public.group_campaigns to authenticated;
create trigger nargis_review_revision before update on public.group_campaigns for each row execute function nargis_private.bump_review_revision();
alter table public.entity_photos add column review_revision bigint not null default 1;
grant select(review_revision) on public.entity_photos to authenticated;
create trigger nargis_review_revision before update on public.entity_photos for each row execute function nargis_private.bump_review_revision();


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


-- STAGED ONLY. Apply after both N12 scripts, after integration review.

create table public.business_subcategories (
 id uuid primary key default gen_random_uuid(), category_id text not null references public.categories(id),
 name text not null check(char_length(trim(name)) between 2 and 60), enabled boolean not null default true,
 unique(category_id,name), unique(category_id,id)
);
alter table public.business_subcategories enable row level security;
revoke all on public.business_subcategories from public,anon,authenticated;
grant select on public.business_subcategories to anon,authenticated;
grant insert(category_id,name),update(name,enabled) on public.business_subcategories to authenticated;
create policy subcategories_read on public.business_subcategories for select to anon,authenticated using(true);
create policy subcategories_admin_insert on public.business_subcategories for insert to authenticated with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())) and exists(select 1 from public.categories c where c.id=category_id and c.business_enabled));
create policy subcategories_admin_update on public.business_subcategories for update to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
insert into public.business_subcategories(category_id,name) values
('shops','سوبر ماركت'),('shops','مخبوزات'),('shops','صيدليات'),('shops','ملابس'),('shops','خضار وفاكهة'),('shops','مطاعم'),('shops','أدوات منزلية'),
('food','وجبات منزلية'),('food','حلويات'),('food','مخبوزات'),('food','وجبات مجمدة'),
('services','سباكة'),('services','كهرباء'),('services','نجارة'),('services','تكييف وتبريد'),('services','دهانات'),('services','صيانة أجهزة'),('services','تنظيف'),('services','ألوميتال'),
('homebiz','هدايا وأعمال يدوية'),('homebiz','خياطة'),('homebiz','منتجات منزلية'),
('delivery','توصيل طلبات'),('delivery','نقل أغراض'),('property','بيع'),('property','إيجار'),('property','تشطيبات'),
('health','عيادات'),('health','تحاليل'),('health','علاج طبيعي'),('education','حضانة'),('education','دروس'),('education','تدريب');
alter table public.businesses add column subcategory_id uuid;
alter table public.businesses add constraint businesses_subcategory_fk foreign key(category_id,subcategory_id) references public.business_subcategories(category_id,id);
grant select(subcategory_id) on public.businesses to anon,authenticated;
grant insert(subcategory_id),update(subcategory_id) on public.businesses to authenticated;
create index businesses_subcategory_idx on public.businesses(subcategory_id,status,area_id);
create function nargis_private.validate_business_subcategory() returns trigger language plpgsql set search_path='' as $$
begin
 if new.subcategory_id is null then return new; end if;
 if tg_op='UPDATE' then if new.subcategory_id is not distinct from old.subcategory_id and new.category_id is not distinct from old.category_id then return new; end if; end if;
 if not exists(select 1 from public.business_subcategories s where s.id=new.subcategory_id and s.category_id=new.category_id and s.enabled) then raise exception 'inactive specialty' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.validate_business_subcategory() from public,anon,authenticated;
create trigger business_subcategory_check before insert or update of category_id,subcategory_id on public.businesses for each row execute function nargis_private.validate_business_subcategory();
-- In-app status inbox: no external messages or private content copied into notices.
create table public.account_notices (
 id bigint generated always as identity primary key, recipient_id uuid not null references auth.users(id) on delete cascade,
 entity_type text not null check(entity_type in ('businesses','catalog_items','offers','community_posts','request_replies','business_verifications','reports','loyalty_programs','group_campaigns','entity_photos','reply_received')),
 entity_id uuid not null, new_status text not null check(new_status in ('approved','rejected','suspended','resolved','dismissed')),
 created_at timestamptz not null default now(), is_read boolean not null default false
);
alter table public.account_notices enable row level security;
revoke all on public.account_notices from public,anon,authenticated;
grant select,update(is_read) on public.account_notices to authenticated;
create policy notices_read on public.account_notices for select to authenticated using(recipient_id=(select auth.uid()));
create policy notices_mark_read on public.account_notices for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
create index notices_recipient_idx on public.account_notices(recipient_id,created_at desc,id desc);
create function nargis_private.notice_on_moderation() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; entity uuid; payload jsonb:=to_jsonb(new); biz uuid; post uuid; resident uuid;
begin
 if old.status is not distinct from new.status or new.status not in ('approved','rejected','suspended','resolved','dismissed') then return new; end if;
 entity:=coalesce(payload->>'id',payload->>'business_id')::uuid;
 biz:=(payload->>'business_id')::uuid; post:=(payload->>'post_id')::uuid;
 if tg_table_name='businesses' then recipient:=(payload->>'owner_id')::uuid;
 elsif tg_table_name='community_posts' then recipient:=(payload->>'author_id')::uuid;
 elsif tg_table_name='reports' then recipient:=(payload->>'reporter_id')::uuid;
 elsif biz is not null then select b.owner_id into recipient from public.businesses b where b.id=biz;
 elsif tg_table_name='entity_photos' and post is not null then select p.author_id into recipient from public.community_posts p where p.id=post;
 end if;
 if recipient is not null then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(recipient,tg_table_name,entity,new.status); end if;
 if tg_table_name='request_replies' and new.status='approved' then
  select p.author_id into resident from public.community_posts p join public.businesses b on b.id=biz where p.id=post and p.status='approved' and not p.closed and b.status='approved';
  if resident is not null and resident is distinct from recipient then insert into public.account_notices(recipient_id,entity_type,entity_id,new_status) values(resident,'reply_received',post,'approved'); end if;
 end if;
 return new;
end $$;
revoke all on function nargis_private.notice_on_moderation() from public,anon,authenticated;
create trigger nargis_notice_status after update of status on public.businesses for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.catalog_items for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.offers for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.community_posts for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.request_replies for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.business_verifications for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.reports for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.loyalty_programs for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.group_campaigns for each row execute function nargis_private.notice_on_moderation();
create trigger nargis_notice_status after update of status on public.entity_photos for each row execute function nargis_private.notice_on_moderation();
-- Atomic catalog changes preserve moderation and optimistic revision control.
create function public.catalog_bulk_availability(p_business uuid,p_items jsonb,p_available boolean) returns integer language plpgsql security invoker set search_path='' as $$
declare total integer; affected integer;
begin
 if auth.uid() is null or p_available is null or p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'invalid selection' using errcode='22023'; end if;
 total:=jsonb_array_length(p_items);
 if total<1 or total>24 or not exists(select 1 from public.businesses b where b.id=p_business and b.owner_id=auth.uid() and b.status='approved') then raise exception 'not authorized or invalid selection' using errcode='42501'; end if;
 update public.catalog_items c set available=p_available,status='pending' from jsonb_to_recordset(p_items) as x(id uuid,revision bigint) where c.id=x.id and c.business_id=p_business and c.review_revision=x.revision and c.status<>'suspended';
 get diagnostics affected=row_count;
 if affected<>total then raise exception 'catalog selection changed' using errcode='40001'; end if;
 return affected;
end $$;
revoke all on function public.catalog_bulk_availability(uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.catalog_bulk_availability(uuid,jsonb,boolean) to authenticated;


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


-- STAGED ONLY: after N15. No scheduler, no remote changes. Expiry hides content, never deletes it.

create function nargis_private.post_lifetime(p_kind text) returns interval language sql immutable set search_path='' as $$
 select case p_kind when 'urgent_service' then interval '1 day' when 'request' then interval '7 days' when 'news' then interval '14 days' when 'lost' then interval '30 days' when 'found' then interval '30 days' when 'used' then interval '30 days' when 'job' then interval '30 days' when 'initiative' then interval '30 days' else interval '7 days' end
$$;
revoke all on function nargis_private.post_lifetime(text) from public,anon,authenticated;
alter table public.community_posts add column expires_at timestamptz;
update public.community_posts set expires_at=created_at+nargis_private.post_lifetime(kind);
alter table public.community_posts alter column expires_at set not null;
grant select(expires_at) on public.community_posts to anon,authenticated;
revoke update(closed,expires_at,kind),insert(expires_at) on public.community_posts from authenticated;
-- Post type is fixed after creation; expiry cannot be extended by changing the type.
create function nargis_private.set_post_expiry() returns trigger language plpgsql security definer set search_path='' as $$ begin
 new.expires_at:=now()+nargis_private.post_lifetime(new.kind); return new;
end $$;
revoke all on function nargis_private.set_post_expiry() from public,anon,authenticated;
create trigger nargis_post_initial_expiry before insert on public.community_posts for each row execute function nargis_private.set_post_expiry();
create index community_expiry_feed_idx on public.community_posts(area_id,kind,expires_at,created_at desc) where status='approved' and not closed;
alter policy community_public on public.community_posts using(status='approved' and not closed and expires_at>now());
alter policy community_owner_update on public.community_posts using(author_id=(select auth.uid()) and status<>'suspended' and not closed and expires_at>now()) with check(author_id=(select auth.uid()) and status='pending' and not closed and expires_at>now());
alter policy reply_merchant_insert on public.request_replies with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused) and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())));
alter policy reply_merchant_update on public.request_replies using(status<>'suspended' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused)) with check(status='pending' and exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status='approved' and not b.paused) and exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') and p.author_id<>(select auth.uid())));
alter policy photos_public on public.entity_photos using(status='approved' and (exists(select 1 from public.businesses b where b.id=business_id and b.status='approved' and not b.paused) or exists(select 1 from public.community_posts p where p.id=post_id and p.status='approved' and not p.closed and p.expires_at>now())));
alter policy photos_owner_insert on public.entity_photos with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())));
alter policy photos_owner_update on public.entity_photos using(status<>'suspended' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now()))) with check(status='pending' and (exists(select 1 from public.businesses b where b.id=business_id and b.owner_id=(select auth.uid()) and b.status<>'suspended') or exists(select 1 from public.community_posts p where p.id=post_id and p.author_id=(select auth.uid()) and p.status<>'suspended' and not p.closed and p.expires_at>now())));
create index loyalty_members_merchant_page_idx on public.loyalty_members(program_id,created_at desc,id desc);
create index group_campaigns_merchant_page_idx on public.group_campaigns(business_id,created_at desc,id desc);
create index post_replies_page_idx on public.request_replies(post_id,created_at desc,id desc);
-- Row lock serializes lifecycle changes and merchant reply writes. Admin moderation of existing replies remains possible.
create function nargis_private.guard_reply_window() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if tg_op='UPDATE' then
  if new.message is not distinct from old.message and new.price is not distinct from old.price and new.status<>'pending' then return new; end if;
 end if;
 perform 1 from public.community_posts p where p.id=new.post_id and p.status='approved' and not p.closed and p.expires_at>now() and p.kind in ('request','urgent_service') for share;
 if not found then raise exception 'request no longer active' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.guard_reply_window() from public,anon,authenticated;
create trigger nargis_reply_window before insert or update on public.request_replies for each row execute function nargis_private.guard_reply_window();
-- Explicit close preserves moderation state and approved reply history. Renew always returns to pending.
create function nargis_private.change_post_lifecycle(p_post uuid,p_action text,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); r public.community_posts%rowtype;
begin
 if uid is null or p_action is null or p_action not in ('close','renew') or p_revision is null or exists(select 1 from nargis_private.account_controls c where c.user_id=uid and c.suspended) then raise exception 'not authorized' using errcode='42501'; end if;
 select * into r from public.community_posts p where p.id=p_post and p.author_id=uid for update;
 if not found or r.status='suspended' or r.review_revision<>p_revision then return false; end if;
 if p_action='close' and not r.closed then
  update public.community_posts set closed=true where id=p_post; return true;
 elsif p_action='renew' and (r.closed or r.expires_at<=now()) then
  -- Count renewal under the existing community post daily quota, atomically.
  update public.community_posts set closed=false,status='pending',expires_at=now()+nargis_private.post_lifetime(r.kind) where id=p_post; return true;
 end if;
 return false;
end $$;
revoke all on function nargis_private.change_post_lifecycle(uuid,text,bigint) from public,anon,authenticated;
grant execute on function nargis_private.change_post_lifecycle(uuid,text,bigint) to authenticated;
create function public.change_post_lifecycle(p_post uuid,p_action text,p_revision bigint) returns boolean language sql security invoker set search_path='' as $$ select nargis_private.change_post_lifecycle(p_post,p_action,p_revision) $$;
revoke all on function public.change_post_lifecycle(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.change_post_lifecycle(uuid,text,bigint) to authenticated;
create trigger nargis_post_renewal_limit before update of expires_at on public.community_posts for each row when(old.expires_at is distinct from new.expires_at) execute function nargis_private.limit_daily_write('12');
-- Moderators cannot approve content that is already hidden by expiry/closure.
create function nargis_private.guard_post_approval_window() returns trigger language plpgsql set search_path='' as $$ begin
 if new.status='approved' and old.status is distinct from new.status and (new.closed or new.expires_at<=now()) then raise exception 'post must be renewed before approval' using errcode='23514'; end if;
 return new;
end $$;
revoke all on function nargis_private.guard_post_approval_window() from public,anon,authenticated;
create trigger nargis_post_approval_window before update of status on public.community_posts for each row execute function nargis_private.guard_post_approval_window();
create or replace function public.admin_queue_counts() returns table(entity_type text,total bigint) language sql stable security invoker set search_path='' as $$
 select q.* from (
 select 'businesses'::text,count(*) from public.businesses where status='pending' union all
 select 'catalog_items'::text,count(*) from public.catalog_items where status='pending' union all
 select 'offers'::text,count(*) from public.offers where status='pending' union all
 select 'community_posts'::text,count(*) from public.community_posts where status='pending' and not closed and expires_at>now() union all
 select 'request_replies'::text,count(*) from public.request_replies where status='pending' union all
 select 'business_verifications'::text,count(*) from public.business_verifications where status='pending' union all
 select 'reports'::text,count(*) from public.reports where status='pending' union all
 select 'loyalty_programs'::text,count(*) from public.loyalty_programs where status='pending' union all
 select 'group_campaigns'::text,count(*) from public.group_campaigns where status='pending' union all
 select 'entity_photos'::text,count(*) from public.entity_photos where status='pending' union all
 select 'moderation_appeals'::text,count(*) from public.moderation_appeals where status='pending' union all
 select 'account_requests'::text,count(*) from public.account_requests where status='pending'
 ) q where exists(select 1 from public.admin_members where user_id=(select auth.uid())) $$;


-- STAGED ONLY: after N16. Do not apply until integration is authorized.

-- N21 integration finding: PostgreSQL CHECK treats NULL AND FALSE as FALSE.
-- Optional fields must be absent or valid for the permitted kind. Existing restrictions remain.
alter table public.community_posts
 drop constraint community_posts_check,
 add constraint community_posts_check check(price is null or (price>=0 and kind='used')),
 drop constraint community_posts_check1,
 add constraint community_posts_check1 check(contact_phone is null or (contact_phone ~ '^01[0125][0-9]{8}$' and kind in ('lost','found','used','job','initiative')));
-- Explicit consent is mandatory for a community post's public phone. Never infer it for historical rows.
alter table public.community_posts add column contact_consent boolean not null default false;
grant select(contact_consent) on public.community_posts to anon,authenticated;
grant insert(contact_consent),update(contact_consent) on public.community_posts to authenticated;
-- Keep legacy rows editable/closable without fabricating consent. Require consent on new contact or approval.
create function nargis_private.guard_community_contact() returns trigger language plpgsql set search_path='' as $$
begin
 if new.contact_phone is not null and not new.contact_consent then
  if tg_op='INSERT' then raise exception 'public phone consent required' using errcode='23514'; end if;
  if new.contact_phone is distinct from old.contact_phone or new.contact_consent is distinct from old.contact_consent or (new.status='approved' and old.status is distinct from new.status) then
   raise exception 'public phone consent required' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function nargis_private.guard_community_contact() from public,anon,authenticated;
create trigger nargis_community_contact_guard before insert or update on public.community_posts for each row execute function nargis_private.guard_community_contact();
-- Historical phone-bearing posts without recorded consent are hidden until their author explicitly consents and resubmits.
-- Preserve the old record, rather than deleting or asserting consent on behalf of its author.
alter policy community_public on public.community_posts using(status='approved' and not closed and expires_at>now() and (contact_phone is null or contact_consent));
alter policy photos_public on public.entity_photos using(status='approved' and (exists(select 1 from public.businesses b where b.id=entity_photos.business_id and b.status='approved' and not b.paused) or exists(select 1 from public.community_posts p where p.id=entity_photos.post_id and p.status='approved' and not p.closed and p.expires_at>now() and (p.contact_phone is null or p.contact_consent))));
-- Explicit correlations and public-eligibility checks; signed-in owners/admins have wider read access under other RLS policies.
alter policy reports_create on public.reports with check(reporter_id=(select auth.uid()) and status='pending' and (
 exists(select 1 from public.businesses b where b.id=reports.business_id and b.status='approved' and not b.paused)
 or exists(select 1 from public.community_posts p where p.id=reports.post_id and p.status='approved' and not p.closed and p.expires_at>now() and (p.contact_phone is null or p.contact_consent))
 or exists(select 1 from public.offers o join public.businesses b on b.id=o.business_id where o.id=reports.offer_id and o.status='approved' and o.starts_at<=now() and o.ends_at>now() and b.status='approved' and not b.paused)
 or exists(select 1 from public.catalog_items c join public.businesses b on b.id=c.business_id where c.id=reports.catalog_id and c.status='approved' and c.available and b.status='approved' and not b.paused)
));


begin;
create table public.home_ad_slots (
 slot smallint primary key check(slot between 1 and 3),
 title text not null check(char_length(btrim(title)) between 1 and 80),
 media_type text not null check(media_type in ('image/jpeg','image/png','image/webp','image/gif','video/mp4')),
 media_b64 text not null check(char_length(media_b64) between 4 and 2000000 and media_b64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
 target_kind text not null check(target_kind in ('business','product','offer','post','external')),
 target_value text not null check(char_length(target_value) between 1 and 1000),
 enabled boolean not null default false,
 starts_at timestamptz not null default now(), ends_at timestamptz not null,
 check(ends_at > starts_at),
 check((target_kind='external' and target_value ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$' and target_value !~ '@') or (target_kind<>'external' and target_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
);
alter table public.home_ad_slots enable row level security;
revoke all on public.home_ad_slots from anon,authenticated,public;
grant select on public.home_ad_slots to anon,authenticated;
grant insert,update,delete on public.home_ad_slots to authenticated;
create policy home_ads_published on public.home_ad_slots for select to anon,authenticated using(enabled and starts_at<=now() and ends_at>now());
create policy home_ads_admin on public.home_ad_slots for all to authenticated using(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid()))) with check(exists(select 1 from public.admin_members a where a.user_id=(select auth.uid())));
commit;
