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
